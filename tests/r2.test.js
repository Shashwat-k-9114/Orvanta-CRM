import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { database, files, statements, migrate } from '../server/db.js';
import { r2From, signV4 } from '../server/r2.js';

/** An in-memory S3/R2 endpoint that records requests and insists on a signature. */
function fakeBucket() {
  const objects = new Map();
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ method: init.method, url, auth: init.headers.authorization });
    assert.match(init.headers.authorization, /^AWS4-HMAC-SHA256 Credential=key\/\d{8}\/auto\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[a-f0-9]{64}$/);
    const path = new URL(url).pathname;
    if (init.method === 'PUT') { objects.set(path, new Uint8Array(init.body)); return new Response('', { status: 200 }); }
    if (init.method === 'GET') return objects.has(path) ? new Response(objects.get(path)) : new Response('', { status: 404 });
    if (init.method === 'DELETE') { objects.delete(path); return new Response(null, { status: 204 }); }
    return new Response('', { status: 400 });
  };
  const bucket = r2From({ R2_ACCOUNT_ID: 'acct', R2_ACCESS_KEY_ID: 'key', R2_SECRET_ACCESS_KEY: 'secret', R2_BUCKET: 'knightarc' }, fetcher);
  return { bucket, objects, calls };
}

async function db() {
  const pg = new PGlite();
  for (const s of statements()) await pg.query(s);
  return database(async (sql, params) => (await pg.query(sql, params)).rows);
}

test('SigV4 matches the AWS documented example', async () => {
  const auth = await signV4({ method: 'GET', path: '/test.txt', region: 'us-east-1', accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    headers: { host: 'examplebucket.s3.amazonaws.com', range: 'bytes=0-9', 'x-amz-content-sha256': 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'x-amz-date': '20130524T000000Z' } });
  assert.ok(auth.endsWith('Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41'));
});

test('R2: uploads go to the bucket, reads and deletes follow, old database files move across', async () => {
  const d = await db();
  const before = files(d); // no R2 yet: stored in the database
  await before.put('org1', 'old.txt', 'text/plain', Buffer.from('saved before R2'));
  const { bucket, objects, calls } = fakeBucket();
  const store = files(d, bucket);
  await store.put('org1', 'new.txt', 'text/plain', Buffer.from('x'.repeat(5000)));
  assert.ok(objects.has('/knightarc/org1/new.txt'), 'new upload is in R2');
  assert.equal((await d.one("SELECT data, location FROM files WHERE key = 'new.txt'")).location, 'r2');
  assert.equal((await d.one("SELECT data FROM files WHERE key = 'new.txt'")).data, null, 'no bytes in the database');
  assert.equal((await store.get('org1', 'new.txt')).toString(), 'x'.repeat(5000), 'gzip round trip');
  assert.equal((await store.get('org1', 'old.txt')).toString(), 'saved before R2', 'old files still readable');
  assert.equal(await store.get('org2', 'new.txt'), null, 'another org cannot read it');

  const moved = await store.moveToR2(10);
  assert.deepEqual(moved, { moved: 1, left: 0, configured: true });
  assert.ok(objects.has('/knightarc/org1/old.txt'));
  assert.equal((await store.get('org1', 'old.txt')).toString(), 'saved before R2');
  assert.equal(await store.used('org1') > 0, true);

  await store.delete('org1', 'new.txt');
  assert.ok(!objects.has('/knightarc/org1/new.txt'));
  assert.equal(await store.get('org1', 'new.txt'), null);
  assert.ok(calls.every((c) => c.url.startsWith('https://acct.r2.cloudflarestorage.com/knightarc/')));
  assert.deepEqual(await files(d).moveToR2(), { moved: 0, left: null, configured: false });
});

test('migration: accounts on the old free plan get a 14-day trial from launch, once', async () => {
  const d = await db();
  const org = (id, trialEnds, paidUntil) => d.run("INSERT INTO orgs (id, name, industry, public_key, is_platform, plan, seats, trial_ends, paid_until, settings, created_at) VALUES (?,?,?,?,0,'free',2,?,?, '{}', '2026-01-01')", id, id, 'retail', `k${id}`, trialEnds, paidUntil);
  await org('freeOld', '2026-02-01', null);
  await org('paying', '2026-02-01', '2027-06-01');
  await org('newTrial', '2026-12-20', null);
  assert.deepEqual(await migrate(d, '2026-12-11'), ['no-free-plan']);
  assert.equal((await d.one("SELECT trial_ends FROM orgs WHERE id = 'freeOld'")).trial_ends, '2026-12-25');
  assert.equal((await d.one("SELECT trial_ends FROM orgs WHERE id = 'newTrial'")).trial_ends, '2026-12-25');
  assert.equal((await d.one("SELECT trial_ends FROM orgs WHERE id = 'paying'")).trial_ends, '2026-02-01', 'paying accounts untouched');
  assert.deepEqual(await migrate(d, '2027-03-01'), [], 'runs once');
});

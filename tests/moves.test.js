import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { database, files, statements } from '../server/db.js';
import { handleApi } from '../server/app.js';
import { todayLocal } from '../shared/money.js';

test('moves rank money first, carry messages, can be done or snoozed, and respect roles', async () => {
  const pg = new PGlite();
  for (const s of statements()) await pg.query(s);
  const db = database(async (sql, params) => (await pg.query(sql, params)).rows);
  const env = { db, files: files(db), SETUP_TOKEN: 't' };
  const client = () => {
    let cookie = '';
    const call = async (method, path, body) => {
      const res = await handleApi(new Request(`https://x.test/api/${path}`, { method, headers: { cookie, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }), env);
      cookie = res.headers.get('set-cookie')?.split(';')[0] || cookie;
      const data = await res.json();
      assert.ok(res.status < 300, `${path} → ${res.status} ${JSON.stringify(data)}`);
      return data;
    };
    return call;
  };
  await client()('POST', 'auth/setup', { setupToken: 't', company: 'Us', name: 'F', email: 'f@us.test', password: 'correct-horse-battery' });
  const shop = client();
  await shop('POST', 'auth/signup', { company: 'Corner Shop', industry: 'retail', name: 'Owner One', email: 'o@t.test', password: 'correct-horse-battery', acceptTerms: true });
  const buyer = await shop('POST', 'r/customers', { name: 'Ravi Kumar', phone: '9000000001' });
  const item = await shop('POST', 'r/products', { name: 'Rice', price: 500, stock: 3, reorderLevel: 5 });
  await shop('POST', 'x/sale', { items: [{ productId: item.id, qty: 2 }], mode: 'credit', customerId: buyer.id });
  await shop('POST', 'r/leads', { name: 'New Lead', stage: 'new', nextFollowUp: todayLocal() });

  let moves = await shop('GET', 'moves');
  assert.equal(moves.items[0].kind, 'money');
  assert.equal(moves.atStake, 1000);
  assert.match(moves.items[0].message.en, /Ravi.*Corner Shop.*₹1,000/);
  assert.match(moves.items[0].message.hi, /रवि|Ravi/);
  assert.deepEqual(new Set(moves.items.map((m) => m.kind)), new Set(['money', 'sales', 'stock']));

  await shop('POST', 'moves', { key: moves.items[0].key, action: 'done' });
  await shop('POST', 'moves', { key: moves.items[1].key, action: 'snooze' });
  const after = await shop('GET', 'moves');
  assert.equal(after.items.length, moves.items.length - 2);
  assert.equal(after.doneToday, 1);
  await shop('POST', 'moves', { key: moves.items[0].key, action: 'undo' });
  assert.equal((await shop('GET', 'moves')).atStake, 1000);

  await shop('POST', 'users', { name: 'Stock Person', email: 's@t.test', role: 'operations', password: 'correct-horse-battery' });
  const ops = client();
  await ops('POST', 'auth/login', { email: 's@t.test', password: 'correct-horse-battery' });
  const theirs = await ops('GET', 'moves');
  assert.ok(theirs.items.every((m) => m.kind !== 'money'));
  assert.equal(theirs.collectedWeek, null);
});

// Businesses outside India: money, tax, dates, documents, and leaving.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { database, files, statements } from '../server/db.js';
import { handleApi } from '../server/app.js';
import { COUNTRIES, formatMoney, regionOf } from '../shared/region.js';

async function app(extra = {}) {
  const pg = new PGlite();
  for (const s of statements()) await pg.query(s);
  const db = database(async (sql, params) => (await pg.query(sql, params)).rows);
  const env = { db, files: files(db), SETUP_TOKEN: 't', ...extra };
  let n = 0;
  const client = () => {
    let cookie = '';
    const ip = `10.9.0.${++n}`;
    const call = async (method, path, body, headers = {}) => {
      const res = await handleApi(new Request(`https://x.test/api/${path}`, { method, headers: { cookie, 'x-client-ip': ip, 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) }), env);
      cookie = res.headers.get('set-cookie')?.split(';')[0] || cookie;
      return { status: res.status, body: await res.json().catch(() => null) };
    };
    call.ok = async (...a) => { const r = await call(...a); assert.ok(r.status < 300, `${a[1]} → ${r.status} ${JSON.stringify(r.body)}`); return r.body; };
    return call;
  };
  await client().ok('POST', 'auth/setup', { setupToken: 't', company: 'Us', name: 'F', email: 'f@us.test', password: 'correct-horse-battery' });
  const tenant = async (industry, country, timezone) => {
    const c = client();
    await c.ok('POST', 'auth/signup', { company: `${industry} ${country}`, industry, country, timezone, name: 'Owner', email: `${industry}.${country}@t.test`.toLowerCase(), password: 'correct-horse-battery', acceptTerms: true });
    return c;
  };
  return { client, tenant, db };
}

test('Every country has a currency the browser can print', () => {
  for (const c of Object.keys(COUNTRIES)) assert.ok(formatMoney(1234.5, regionOf({ region: { country: c } })), c);
  assert.equal(formatMoney(1500, regionOf({ region: { country: 'JP' } })).replace(/[^\d,.]/g, ''), '1,500');
});

test('A business without a tax number charges no tax, and one with it charges its own rate', async () => {
  const a = await app();
  const c = await a.tenant('retail', 'GB', 'Europe/London');
  const p = await c.ok('POST', 'r/products', { name: 'Tea', price: 120, stock: 50, gstRate: 20 });
  const plain = await c.ok('POST', 'x/sale', { items: [{ productId: p.id, qty: 1 }], mode: 'cash' });
  assert.equal(plain.taxAmount || 0, 0);
  await c.ok('PUT', 'org', { company: { gstin: 'GB123456789', taxRate: 20 } });
  const taxed = await c.ok('POST', 'x/sale', { items: [{ productId: p.id, qty: 1 }], mode: 'cash' });
  assert.ok(taxed.taxAmount === 20, JSON.stringify(taxed));
  const today = taxed.date;
  const r = await c.ok('GET', `gst/summary?from=${today}&to=${today}`);
  assert.ok(Math.abs(r.byRate.find((x) => x.rate === 20).tax - 20) < 0.01, JSON.stringify(r));
  assert.equal((await c('GET', 'gst/gstr1?month=2026-12')).status, 404, 'GST returns are Indian');
  // Money exists now, so the currency cannot change.
  assert.equal((await c('PUT', 'org', { region: { country: 'US' } })).status, 409);
});

test('A clinic can charge the doctor’s fee once, and again after the bill is cancelled', async () => {
  const a = await app();
  const c = await a.tenant('clinic', 'IN');
  const who = await c.ok('POST', 'r/customers', { name: 'Meera', phone: '9876543210' });
  const visit = await c.ok('POST', 'r/appointments', { customerId: who.id, doctor: 'Dr Rao', date: '2026-12-23', start: '10:00', end: '10:15', status: 'booked' });
  const bill = await c.ok('POST', 'x/visit-fee', { id: visit.id, fee: 500, mode: 'cash' });
  assert.equal(bill.total, 500);
  assert.equal((await c('POST', 'x/visit-fee', { id: visit.id, fee: 500, mode: 'cash' })).status, 409);
  await c.ok('POST', 'x/sale-void', { id: bill.id, reason: 'wrong fee' });
  await c.ok('POST', 'x/visit-fee', { id: visit.id, fee: 400, mode: 'upi' });
});

test('A closed account is erased after 30 days and nobody else is touched', async () => {
  const a = await app({ CRON_SECRET: 'cron' });
  const gone = await a.tenant('retail', 'US', 'America/New_York');
  const stays = await a.tenant('salon', 'AE', 'Asia/Dubai');
  await gone.ok('POST', 'r/customers', { name: 'Ann' });
  await stays.ok('POST', 'r/customers', { name: 'Noor' });
  assert.equal((await gone('POST', 'org/delete', { password: 'nope' })).status >= 400, true);
  const { deleteOn } = await gone.ok('POST', 'org/delete', { password: 'correct-horse-battery' });
  assert.match(deleteOn, /^\d{4}-\d\d-\d\d$/);
  const cron = () => a.client().ok('GET', 'cron/daily', undefined, { authorization: 'Bearer cron' });
  assert.equal((await cron()).erased, 0);
  const org = await a.db.one("SELECT id, settings FROM orgs WHERE name = 'retail US'");
  await a.db.run('UPDATE orgs SET settings = ? WHERE id = ?', JSON.stringify({ ...JSON.parse(org.settings), deleteOn: '2026-01-01' }), org.id);
  const run = await cron();
  assert.deepEqual([run.erased, run.failed], [1, 0]);
  assert.equal(await a.db.one('SELECT id FROM orgs WHERE id = ?', org.id) ?? null, null);
  assert.equal((await a.db.all('SELECT id FROM records WHERE org_id = ?', org.id)).length, 0);
  assert.equal((await stays.ok('GET', 'r/customers')).length ?? (await stays.ok('GET', 'r/customers')).items.length, 1);
});

test('Two businesses served at the same moment keep their own currency', async () => {
  const a = await app();
  const [us, jp] = [await a.tenant('retail', 'US'), await a.tenant('retail', 'JP')];
  const seen = await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? us : jp).ok('GET', 'me')));
  seen.forEach((s, i) => assert.equal(s.org.region.country, i % 2 ? 'US' : 'JP'));
});

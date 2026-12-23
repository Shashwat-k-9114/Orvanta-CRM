import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { database, files, statements } from '../server/db.js';
import { handleApi } from '../server/app.js';
import { todayLocal } from '../shared/money.js';

const day = (n) => todayLocal(new Date(Date.now() + n * 86400000));

async function app() {
  const pg = new PGlite();
  for (const s of statements()) await pg.query(s);
  const db = database(async (sql, params) => (await pg.query(sql, params)).rows);
  const env = { db, files: files(db), SETUP_TOKEN: 't' };
  let n = 0;
  const client = () => {
    let cookie = '';
    const ip = `10.1.0.${++n}`;
    const call = async (method, path, body) => {
      const res = await handleApi(new Request(`https://x.test/api/${path}`, { method, headers: { cookie, 'x-client-ip': ip, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }), env);
      cookie = res.headers.get('set-cookie')?.split(';')[0] || cookie;
      return { status: res.status, body: await res.json() };
    };
    call.ok = async (...args) => {
      const r = await call(...args);
      assert.ok(r.status < 300, `${args[1]} → ${r.status} ${JSON.stringify(r.body)}`);
      return r.body;
    };
    return call;
  };
  const platform = client();
  await platform.ok('POST', 'auth/setup', { setupToken: 't', company: 'Us', name: 'F', email: 'f@us.test', password: 'correct-horse-battery' });
  const tenant = async (industry) => {
    const c = client();
    await c.ok('POST', 'auth/signup', { company: industry, industry, name: 'Owner', email: `${industry}@t.test`, password: 'correct-horse-battery', acceptTerms: true });
    return c;
  };
  return { client, platform, tenant };
}

test('counter: first-expiry stock, no overselling, no GST until registered, credit and import', async () => {
  const a = await app();
  const shop = await a.tenant('retail');
  const item = await shop.ok('POST', 'r/products', { name: 'Syrup', price: 118, gstRate: 18, stock: 0 });
  await shop.ok('POST', 'x/receive', { items: [{ productId: item.id, qty: 5, batchNo: 'OLD', expiry: day(-1) }] });
  await shop.ok('POST', 'x/receive', { items: [{ productId: item.id, qty: 2, batchNo: 'SOON', expiry: day(10) }, { productId: item.id, qty: 4, batchNo: 'LATER', expiry: day(300) }] });
  assert.equal((await shop('POST', 'x/sale', { items: [{ productId: item.id, qty: 7 }] })).status, 409, 'expired stock cannot be sold');

  const [x, y] = await Promise.all([shop('POST', 'x/sale', { items: [{ productId: item.id, qty: 4 }], mode: 'upi' }), shop('POST', 'x/sale', { items: [{ productId: item.id, qty: 4 }] })]);
  assert.deepEqual([x.status, y.status].sort(), [201, 409], 'two counters cannot sell the same stock');
  const left = Object.fromEntries((await shop.ok('GET', 'r/batches')).items.map((b) => [b.batchNo, b.qty]));
  assert.deepEqual(left, { OLD: 5, SOON: 0, LATER: 2 });
  assert.equal((x.status === 201 ? x : y).body.taxAmount, 0);

  await shop.ok('PUT', 'org', { company: { gstin: '27ABCPE1234F1ZB' } });
  const buyer = await shop.ok('POST', 'r/customers', { name: 'Regular' });
  const credit = await shop.ok('POST', 'x/sale', { items: [{ productId: item.id, qty: 1 }], mode: 'credit', customerId: buyer.id });
  assert.equal(credit.taxAmount, 18);
  assert.equal((await shop.ok('GET', 'dashboard')).money.receivable, 118);
  await shop.ok('POST', 'x/sale-collect', { id: credit.id, mode: 'cash' });
  assert.equal((await shop.ok('GET', 'dashboard')).money.receivable, 0);
  assert.equal((await shop('POST', 'r/sales', { total: 1 })).status, 403, 'bills cannot be typed in by hand');

  const before = (await shop.ok('GET', `r/products/${item.id}`)).stock;
  const wrong = await shop.ok('POST', 'x/sale', { items: [{ productId: item.id, qty: 1 }] });
  await shop.ok('POST', 'x/sale-void', { id: wrong.id, reason: 'wrong item' });
  assert.equal((await shop.ok('GET', `r/products/${item.id}`)).stock, before);
  assert.equal((await shop.ok('GET', 'r/batches')).items.find((b) => b.batchNo === 'LATER').qty, 1);
  assert.equal((await shop('POST', 'x/sale-void', { id: wrong.id, reason: 'again' })).status, 409);
  await shop.ok('POST', 'x/sale-void', { id: credit.id, reason: 'test' });
  await shop.ok('POST', 'x/sale', { items: [{ productId: item.id, qty: 1 }], mode: 'credit', customerId: buyer.id });

  const imported = await shop.ok('POST', 'import/customers', { rows: [{ name: 'A' }, { phone: '1' }] });
  assert.equal(imported.imported, 1);
  assert.equal(imported.errors.length, 1);
  assert.equal((await shop.ok('GET', 'export')).data.sales.length, 4);
});

test('restaurant, hotel, hospital, factory and fees', async () => {
  const a = await app();
  const cafe = await a.tenant('restaurant');
  const dish = await cafe.ok('POST', 'r/products', { name: 'Dosa', price: 100 });
  let tab = await cafe.ok('POST', 'x/tab-add', { table: 'T1', items: [{ productId: dish.id, qty: 2, note: 'crisp' }] });
  tab = await cafe.ok('POST', 'x/tab-add', { table: 'T1', items: [{ productId: dish.id, qty: 1 }] });
  assert.equal(tab.lines.length, 2);
  await cafe.ok('POST', 'x/tab-line', { id: tab.id, lineId: tab.lines[1].id, state: 'cancelled' });
  assert.equal((await cafe.ok('POST', 'x/tab-bill', { id: tab.id, mode: 'cash' })).total, 200);
  assert.equal((await cafe('POST', 'x/tab-bill', { id: tab.id, mode: 'cash' })).status, 409);

  const hotel = await a.tenant('hotel');
  const guest = await hotel.ok('POST', 'r/customers', { name: 'G' });
  const room = await hotel.ok('POST', 'r/rooms', { name: '101', rate: 2000 });
  const stay = await hotel.ok('POST', 'r/stays', { customerId: guest.id, room: '101', roomId: room.id, checkIn: day(-2), checkOut: day(1), charges: [{ desc: 'Laundry', qty: 1, price: 150 }] });
  assert.equal((await hotel.ok('POST', 'x/bill', { id: stay.id, dryRun: true })).total, 4150);
  await hotel.ok('POST', 'x/bill', { id: stay.id, mode: 'card' });
  assert.equal((await hotel.ok('GET', `r/stays/${stay.id}`)).status, 'checked-out');
  assert.equal((await hotel.ok('GET', 'r/housekeeping')).items[0].status, 'dirty');
  assert.equal((await hotel('POST', 'x/bill', { id: stay.id, mode: 'card' })).status, 409);
  assert.equal((await hotel('POST', 'x/sale', { items: [{ desc: 'x', price: 1 }] })).status, 403, 'no counter in this edition');

  const factory = await a.tenant('manufacturing');
  const steel = await factory.ok('POST', 'r/products', { name: 'Steel', stock: 10 });
  const bracket = await factory.ok('POST', 'r/products', { name: 'Bracket', stock: 0 });
  await factory.ok('POST', 'r/boms', { title: 'Bracket', productId: bracket.id, components: [{ productId: steel.id, qty: 2 }] });
  const wo = await factory.ok('POST', 'r/workorders', { title: 'WO', quantity: 4, productId: bracket.id });
  assert.equal((await factory('POST', 'x/produce', { id: wo.id, qty: 6 })).status, 409);
  const done = await factory.ok('POST', 'x/produce', { id: wo.id, qty: 4, rejected: 1 });
  assert.equal(done.status, 'done');
  assert.equal((await factory.ok('GET', `r/products/${steel.id}`)).stock, 0);
  assert.equal((await factory.ok('GET', `r/products/${bracket.id}`)).stock, 4);

  const school = await a.tenant('education');
  await school.ok('POST', 'r/customers', { name: 'S1', batch: 'A' });
  await school.ok('POST', 'r/customers', { name: 'S2', batch: 'B' });
  const input = { title: 'Term 1', amount: 5000, due: day(0) };
  assert.equal((await school.ok('POST', 'x/fees-generate', input)).created, 2);
  assert.equal((await school.ok('POST', 'x/fees-generate', input)).created, 0);
  const [fee] = (await school.ok('GET', 'r/fees')).items;
  await school.ok('POST', 'x/fee-collect', { id: fee.id, mode: 'upi' });
  assert.equal((await school.ok('GET', 'dashboard')).money.collectedThisMonth, 5000);
});

test('subscription payment by UPI reference and owner password reset', async () => {
  const a = await app();
  await a.platform.ok('PUT', 'org', { company: { upiId: 'us@bank', legalName: 'Us' } });
  const t = await a.tenant('general');
  assert.equal((await t.ok('GET', 'me')).payTo.upiId, 'us@bank');
  await t.ok('POST', 'org/plan', { plan: 'starter', seats: 3, cycle: 'annual', utr: '123456789012' });
  const [row] = (await a.platform.ok('GET', 'platform/overview')).tenants;
  assert.equal(row.requested.utr, '123456789012');
  assert.equal(row.requested.amount, 499 * 3 * 12);
  const { temporary } = await a.platform.ok('PUT', `platform/tenants/${row.id}`, { resetOwner: true });
  assert.equal((await t('GET', 'me')).status, 401);
  await a.client().ok('POST', 'auth/login', { email: 'general@t.test', password: temporary });
});

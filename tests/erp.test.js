import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { database, files, statements } from '../server/db.js';
import { handleApi } from '../server/app.js';
import { ean13 } from '../server/ops.js';
import { BRAND } from '../shared/brand.js';
import { todayLocal } from '../shared/money.js';

async function app() {
  const pg = new PGlite();
  for (const s of statements()) await pg.query(s);
  const db = database(async (sql, params) => (await pg.query(sql, params)).rows);
  const env = { db, files: files(db), SETUP_TOKEN: 't' };
  let n = 0;
  const client = () => {
    let cookie = '';
    const ip = `10.2.0.${++n}`;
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
  return { tenant };
}

test('inventory: reorder, receive a purchase order, count stock, unique barcodes', async () => {
  const a = await app();
  const shop = await a.tenant('retail');
  assert.equal((await shop.ok('GET', 'me')).payTo.upiId, BRAND.upiId);
  const vendor = await shop.ok('POST', 'r/vendors', { name: 'Supplier' });
  const item = await shop.ok('POST', 'r/products', { name: 'Tea', stock: 2, reorderLevel: 10, cost: 50, vendorId: vendor.id });
  await shop.ok('POST', 'r/products', { name: 'Orphan', stock: 0, reorderLevel: 5 });

  const first = await shop.ok('POST', 'x/reorder', {});
  assert.deepEqual([first.orders, first.withoutSupplier], [1, ['Orphan']]);
  assert.equal((await shop.ok('POST', 'x/reorder', {})).orders, 0, 'no duplicate orders');
  const [po] = (await shop.ok('GET', 'r/purchaseorders')).items;
  assert.equal(po.items[0].qty, 18);
  assert.equal((await shop('PUT', `r/purchaseorders/${po.id}`, { status: 'received' })).status, 409);
  await shop.ok('POST', 'x/po-receive', { id: po.id });
  assert.equal((await shop('POST', 'x/po-receive', { id: po.id })).status, 409);
  assert.equal((await shop.ok('GET', `r/products/${item.id}`)).stock, 20);
  assert.equal((await shop.ok('GET', 'dashboard')).money.payable, 900);

  await shop.ok('POST', 'x/stock-count', { productId: item.id, counted: 17, note: 'damaged' });
  assert.equal((await shop.ok('GET', `r/products/${item.id}`)).stock, 17);

  assert.equal((await shop.ok('POST', 'x/barcodes', {})).assigned, 2);
  const { barcode } = await shop.ok('GET', `r/products/${item.id}`);
  assert.match(barcode, /^20\d{11}$/);
  assert.equal((await shop('POST', 'r/products', { name: 'Copy', barcode })).status, 409);
  assert.equal(ean13(1), '2000000000015');
});

test('field sales and school ERP', async () => {
  const a = await app();
  const team = await a.tenant('fieldsales');
  const outlet = await team.ok('POST', 'r/customers', { name: 'Outlet', area: 'North' });
  const visit = await team.ok('POST', 'x/checkin', { customerId: outlet.id, outcome: 'Order taken', orderValue: 1200, lat: 28.6139, lng: 77.209, accuracy: 12, nextVisit: '2027-01-10' });
  assert.equal(visit.lat, '28.6139');
  assert.equal((await team.ok('GET', `r/customers/${outlet.id}`)).nextVisit, '2027-01-10');
  assert.equal((await team.ok('GET', 'r/orders')).items[0].amount, 1200);
  assert.equal((await team('POST', 'r/checkins', { person: 'fake' })).status, 403, 'visits cannot be typed in by hand');
  assert.equal((await team('POST', 'x/checkin', { customerId: outlet.id, outcome: 'x', lat: 999 })).status, 400);

  const school = await a.tenant('education');
  const s = await school.ok('POST', 'r/customers', { name: 'Diya', batch: 'Grade 5' });
  await school.ok('POST', 'x/attendance', { date: todayLocal(), marks: { [s.id]: 'present' } });
  await school.ok('POST', 'x/attendance', { date: todayLocal(), marks: { [s.id]: 'absent' } });
  const marked = (await school.ok('GET', 'r/attendance')).items;
  assert.deepEqual([marked.length, marked[0].status], [1, 'absent']);

  const exam = await school.ok('POST', 'r/exams', { name: 'Term 1', maxMarks: 50, subjects: ['Maths'] });
  assert.equal((await school('POST', 'x/marks', { examId: exam.id, subject: 'Maths', scores: { [s.id]: 51 } })).status, 400);
  await school.ok('POST', 'x/marks', { examId: exam.id, subject: 'Maths', scores: { [s.id]: 41 } });
  assert.equal((await school.ok('GET', 'r/marks')).items[0].score, 41);

  const period = { subject: 'Maths', batch: 'Grade 5', teacher: 'Mr N', weekday: 'Monday', start: '09:00', end: '09:45' };
  await school.ok('POST', 'r/timetable', period);
  assert.equal((await school('POST', 'r/timetable', { ...period, batch: 'Grade 6' })).status, 409);
  await school.ok('POST', 'r/timetable', { ...period, weekday: 'Tuesday' });
});

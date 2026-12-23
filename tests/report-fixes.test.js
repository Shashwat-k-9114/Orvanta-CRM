import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { database, files, statements } from '../server/db.js';
import { handleApi } from '../server/app.js';
import { todayLocal, computeTotals } from '../shared/money.js';
import { buildSchema } from '../shared/schema.js';
import { INDUSTRY_LIST } from '../shared/industries.js';
import { isGSTIN, isPAN, idProblem } from '../shared/taxids.js';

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


test('BUG_01: no list view shows item lines, and goods received lists after receiving stock', async () => {
  for (const pack of INDUSTRY_LIST) {
    for (const stock of [true, false]) {
      for (const [type, def] of Object.entries(buildSchema(pack.slug, { stock }))) {
        for (const k of def.list) assert.notEqual(def.fields.find((f) => f.name === k)?.type, 'items', `${pack.slug}.${type} lists item lines in its list`);
      }
    }
  }
  const a = await app();
  const h = await a.tenant('hospital');
  const p = await h.ok('POST', 'r/products', { name: 'Saline', price: 50, stock: 0 });
  await h.ok('POST', 'x/receive', { items: [{ productId: p.id, qty: 10, cost: 20, batchNo: 'B1', expiry: day(100) }] });
  const list = await h.ok('GET', 'r/purchases');
  assert.equal(list.items.length, 1);
  assert.ok(Array.isArray(list.items[0].lines));
});

test('BUG_02: every move carries Hindi text and a Hindi message', async () => {
  const a = await app();
  const shop = await a.tenant('retail');
  const c = await shop.ok('POST', 'r/customers', { name: 'Ravi Kumar', phone: '9876543210' });
  await shop.ok('POST', 'r/leads', { name: 'Neha', phone: '9876500000', nextFollowUp: day(-2) });
  await shop.ok('POST', 'r/tasks', { title: 'Call the CA', due: day(0) });
  const item = await shop.ok('POST', 'r/products', { name: 'Ghee', price: 500, stock: 20 });
  await shop.ok('POST', 'x/sale', { items: [{ productId: item.id, qty: 1 }], mode: 'credit', customerId: c.id });
  const { items } = await shop.ok('GET', 'moves');
  assert.ok(items.length >= 3);
  for (const m of items) {
    assert.ok(m.hi?.title && m.hi?.why, `${m.key} has Hindi`);
    if (m.message) assert.match(m.message.hi, /[ऀ-ॿ]/);
  }
});

test('UX_01 and UX_02: Stock & purchasing is its own group and a per-business switch', async () => {
  const edu = buildSchema('education');
  for (const k of ['purchases', 'purchaseorders', 'adjustments']) assert.equal(edu[k], undefined, `schools start without ${k}`);
  assert.ok(!Object.values(edu).some((d) => d.group === 'Industry' && ['Suppliers', 'Goods received'].includes(d.label)));
  const shop = buildSchema('retail');
  for (const k of ['purchases', 'purchaseorders', 'adjustments']) assert.equal(shop[k].group, 'Stock');
  assert.ok(buildSchema('startup', { stock: true }).purchases, 'a startup can switch on goods received');

  const a = await app();
  const school = await a.tenant('education');
  assert.equal((await school.ok('GET', 'me')).org.modules.stock, false);
  assert.equal((await school('GET', 'r/purchaseorders')).status, 404);
  await school.ok('PUT', 'org', { modules: { stock: true } });
  assert.equal((await school.ok('GET', 'me')).org.modules.stock, true);
  await school.ok('GET', 'r/purchaseorders');
  const startup = await a.tenant('startup');
  assert.equal((await startup('POST', 'x/receive', { items: [] })).status, 403, 'receiving is off until switched on');
  await startup.ok('PUT', 'org', { modules: { stock: true } });
  await startup.ok('GET', 'r/purchases');
});

test('IDEA_01: discounts as rupees or percent', async () => {
  const doc = { items: [{ desc: 'A', qty: 2, price: 500 }], gstRate: 18 };
  assert.equal(computeTotals({ ...doc, discount: 100 }).taxable, 900);
  const pct = computeTotals({ ...doc, discount: 10, discountType: 'percent' });
  assert.equal(pct.discount, 100);
  assert.equal(pct.discountPct, 10);
  assert.equal(computeTotals({ ...doc, discount: 150, discountType: 'percent' }).taxable, 0, 'capped at 100%');

  const a = await app();
  const shop = await a.tenant('retail');
  const item = await shop.ok('POST', 'r/products', { name: 'Shirt', price: 1000, stock: 10 });
  const bill = await shop.ok('POST', 'x/sale', { items: [{ productId: item.id, qty: 2 }], discount: 15, discountType: 'percent' });
  assert.equal(bill.discount, 300);
  assert.equal(bill.total, 1700);
  assert.equal((await shop('POST', 'x/sale', { items: [{ productId: item.id, qty: 1 }], discount: 120, discountType: 'percent' })).status, 400);
  const buyer = await shop.ok('POST', 'r/customers', { name: 'School' });
  const q = await shop.ok('POST', 'r/quotations', { title: 'Uniforms', customerId: buyer.id, items: [{ desc: 'Shirt', qty: 10, price: 400 }], discount: 5, discountType: 'percent', gstRate: 5 });
  assert.equal(q.totals.discount, 200);
});

test('IDEA_02: schools get a class register', async () => {
  const school = buildSchema('education');
  assert.equal(school.customers.fields.find((f) => f.name === 'batch').label, 'Class / section');
  const { INDUSTRIES } = await import('../shared/industries.js');
  assert.ok(INDUSTRIES.education.apps.includes('classes'));
  assert.ok(INDUSTRIES.college.apps.includes('classes'));
});

test('GSTIN is 15 and PAN is 10 characters, with format and check digit', async () => {
  assert.ok(isGSTIN('27AAPFU0939F1ZV'));
  assert.ok(isGSTIN('27aapfu0939f1zv'), 'lower case is accepted and cleaned');
  assert.ok(!isGSTIN('27AAPFU0939F1ZX'), 'wrong check digit');
  assert.ok(!isGSTIN('27AAPFU0939F1Z'), 'too short');
  assert.ok(!isGSTIN('00AAPFU0939F1ZV'), 'not a state');
  assert.match(idProblem('gstin', '27AAPFU0939F1ZV1'), /exactly 15/);
  assert.ok(isPAN('ABCPE1234F'));
  assert.ok(!isPAN('ABCPE1234'));
  assert.match(idProblem('pan', 'ABCPE12345F'), /exactly 10/);

  const a = await app();
  const shop = await a.tenant('professional');
  assert.equal((await shop('POST', 'r/customers', { name: 'X', gstin: '27ABCDE1234F1Z5' })).status, 400);
  assert.equal((await shop('POST', 'r/customers', { name: 'X', pan: 'ABCPE1234' })).status, 400);
  const ok = await shop.ok('POST', 'r/customers', { name: 'Y', gstin: '27 aapfu 0939 f1zv', pan: 'abcpe1234f' });
  assert.equal(ok.gstin, '27AAPFU0939F1ZV');
  assert.equal(ok.pan, 'ABCPE1234F');
  assert.equal((await shop('POST', 'r/vendors', { name: 'V', gstin: 'NOTAGSTIN' })).status, 400);
  assert.equal((await shop('PUT', 'org', { company: { gstin: '27AAPFU0939F1ZX' } })).status, 400);
  await shop.ok('PUT', 'org', { company: { gstin: '27AAPFU0939F1ZV', pan: 'AAPFU0939F' } });
  assert.equal((await shop.ok('GET', 'me')).org.company.state, '27', 'state follows the GSTIN');
});

test('subscription GST: our invoice splits CGST/SGST or IGST once we are registered', async () => {
  const a = await app();
  const { gstinCheckChar } = await import('../shared/taxids.js');
  const ours = `06ABCPE1234F1Z${gstinCheckChar('06ABCPE1234F1Z')}`;
  await a.platform.ok('PUT', 'org', { company: { legalName: 'KnightArc Pvt Ltd', gstin: ours } });
  const t = await a.tenant('retail');
  await t.ok('PUT', 'org', { company: { gstin: '27AAPFU0939F1ZV' } });
  const id = (await a.platform.ok('GET', 'platform/overview')).tenants[0].id;
  const r = await a.platform.ok('PUT', `platform/tenants/${id}`, { plan: 'starter', seats: 2, cycle: 'monthly', paidUntil: day(30) });
  const inv = (await a.platform.ok('GET', 'r/invoices')).items.find((i) => i.number === r.invoice);
  assert.equal(inv.docType, 'tax-invoice');
  assert.equal(inv.supplyType, 'inter', 'Haryana to Maharashtra is IGST');
  assert.equal(inv.totals.taxable, 499 * 1.25 * 2);
  assert.equal(inv.totals.igst, Math.round(499 * 1.25 * 2 * 18) / 100);
});

// Fixes from the December 2026 testing sheet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { database, files, statements } from '../server/db.js';
import { handleApi } from '../server/app.js';
import { buildSchema, STATE_OPTIONS, parseDate, coerceRow, validate } from '../shared/schema.js';
import hi from '../src/i18n/hi.js';
import { INDUSTRY_LIST } from '../shared/industries.js';
import { APPS } from '../shared/specialist.js';

async function app(extraEnv = {}) {
  const pg = new PGlite();
  for (const s of statements()) await pg.query(s);
  const db = database(async (sql, params) => (await pg.query(sql, params)).rows);
  const env = { db, files: files(db), SETUP_TOKEN: 't', ...extraEnv };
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
  const tenant = async (industry, email = `${industry}@t.test`) => {
    const c = client();
    await c.ok('POST', 'auth/signup', { company: industry, industry, name: 'Owner', email, password: 'correct-horse-battery', acceptTerms: true });
    return c;
  };
  return { client, tenant, db };
}

test('States are listed alphabetically by name', () => {
  const names = STATE_OPTIONS.map((o) => o.replace(/^\d+-/, ''));
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)));
  assert.equal(STATE_OPTIONS[0], '35-Andaman and Nicobar Islands');
});

test('Import accepts Indian dates, Excel serial dates and states by name or code', async () => {
  assert.equal(parseDate('09-11-2004'), '2004-11-09');
  assert.equal(parseDate('9/11/04'), '2004-11-09');
  assert.equal(parseDate(38300), '2004-11-09');
  assert.equal(parseDate('9 Nov 2004'), '2004-11-09');
  const { tenant } = await app();
  const t = await tenant('general');
  const r = await t.ok('POST', 'import/customers', { rows: [
    { name: 'Ravi', state: 'Delhi', dob: '09-11-2004', phone: 9818383499, marketingConsent: 'yes' },
    { name: 'Neha', state: '27', dob: '15/08/1990' },
    { name: 'Imran', state: 'tamil nadu', dob: 38300 },
    { name: 'Bad', state: 'Atlantis' },
  ] });
  assert.equal(r.imported, 3);
  assert.match(r.errors[0], /Row 5: State/);
  const list = (await t.ok('GET', 'r/customers')).items;
  const ravi = list.find((c) => c.name === 'Ravi');
  assert.equal(ravi.state, '07-Delhi');
  assert.equal(ravi.dob, '2004-11-09');
  assert.equal(ravi.phone, '9818383499');
  assert.equal(ravi.marketingConsent, true);
  assert.equal(list.find((c) => c.name === 'Neha').state, '27-Maharashtra');
  assert.equal(list.find((c) => c.name === 'Imran').dob, '2004-11-09');
});

test('Phone numbers, ABHA numbers and long text are checked', async () => {
  const { tenant } = await app();
  const clinic = await tenant('clinic');
  assert.equal((await clinic('POST', 'r/customers', { name: 'A', phone: 'call me' })).status, 400);
  assert.equal((await clinic('POST', 'r/customers', { name: 'A', emergencyContact: 'high fever' })).status, 400);
  assert.equal((await clinic('POST', 'r/customers', { name: 'A', phone: '12' })).status, 400);
  assert.equal((await clinic('POST', 'r/customers', { name: 'A', abha: '1234' })).status, 400);
  assert.equal((await clinic('POST', 'r/customers', { name: 'A', abha: 'abcd-efgh-ijkl-mn' })).status, 400);
  assert.equal((await clinic('POST', 'r/customers', { name: 'A', phone: '1'.repeat(40) })).status, 400);
  const ok = await clinic.ok('POST', 'r/customers', { name: 'A', phone: '+91 98183 83499', emergencyContact: '98100-00001', abha: '12-3456-7890-1234' });
  assert.equal(ok.abha, '12345678901234');
  const agency = await tenant('agency');
  assert.equal((await agency('POST', 'r/leads', { name: 'L', phone: 'abcdefghij' })).status, 400);
  assert.equal((await agency('POST', 'r/leads', { name: 'x'.repeat(600) })).status, 400);
  const ca = await tenant('professional');
  assert.equal((await ca('POST', 'r/customers', { name: 'C', pan: 'ABCPE1234FXXXX' })).status, 400);
  assert.equal((await ca('POST', 'r/customers', { name: 'C', gstin: '27ABCPE1234F1ZBXXXXX' })).status, 400);
});

test('GST on quotations is kept for a registered business and explained as zero for one that is not', async () => {
  const { tenant } = await app();
  const t = await tenant('general');
  const c = await t.ok('POST', 'r/customers', { name: 'Asha' });
  const q = await t.ok('POST', 'r/quotations', { title: 'Q', customerId: c.id, items: [{ desc: 'W', qty: 1, price: 1000 }], gstRate: 12 });
  assert.equal(q.total, 1000, 'not GST registered: no GST');
  await t.ok('PUT', 'org', { company: { gstin: '27ABCPE1234F1ZB' } });
  const q2 = await t.ok('POST', 'r/quotations', { title: 'Q2', customerId: c.id, items: [{ desc: 'W', qty: 1, price: 1000 }], gstRate: 12 });
  assert.equal(q2.gstRate, 12);
  assert.equal(q2.total, 1120);
  const back = await t.ok('GET', `r/quotations/${q2.id}`);
  assert.equal(back.totals.gst, 120);
});

test('Sample records can be added once and removed without touching real records', async () => {
  const { tenant } = await app();
  const t = await tenant('salon');
  const mine = await t.ok('POST', 'r/customers', { name: 'Real client' });
  const r = await t.ok('POST', 'x/sample-data', {});
  assert.ok(r.added >= 8);
  assert.equal((await t('POST', 'x/sample-data', {})).status, 409);
  assert.equal((await t.ok('GET', 'r/leads')).items.length, 3);
  const gone = await t.ok('POST', 'x/sample-data', { remove: true });
  assert.equal(gone.removed, r.added);
  const left = (await t.ok('GET', 'r/customers')).items;
  assert.deepEqual(left.map((c) => c.id), [mine.id]);
});

test('Billing counter refuses to sell more than is in stock', async () => {
  const { tenant } = await app();
  const t = await tenant('clinic');
  const p = await t.ok('POST', 'r/products', { name: 'Paracetamol strip', price: 30, stock: 2 });
  assert.equal((await t('POST', 'x/sale', { items: [{ productId: p.id, qty: 3 }], mode: 'cash' })).status, 409);
  await t.ok('POST', 'x/sale', { items: [{ productId: p.id, qty: 2 }], mode: 'cash' });
});

test('Email confirmation: link sent on signup confirms the address once', async () => {
  const sent = [];
  const fakeFetch = async (url, init) => { sent.push(JSON.parse(init.body)); return new Response('{}', { status: 200 }); };
  const { tenant } = await app({ RESEND_API_KEY: 'k', EMAIL_FROM: 'KnightArc <hi@x.test>', fetch: fakeFetch, SITE_URL: 'https://x.test' });
  const t = await tenant('general', 'new@t.test');
  const mail = sent.find((m) => m.subject.includes('Confirm'));
  assert.ok(mail, 'verification email sent');
  assert.equal((await t.ok('GET', 'me')).user.emailVerified, false);
  const token = mail.text.match(/verify\?token=([a-f0-9]{64})/)[1];
  await t.ok('POST', 'auth/verify', { token });
  assert.equal((await t.ok('GET', 'me')).user.emailVerified, true);
  assert.equal((await t('POST', 'auth/verify', { token })).status, 400, 'a link works once');
});

test('Every section and screen name has a Hindi translation', () => {
  const missing = new Set();
  for (const p of INDUSTRY_LIST) for (const stock of [true, false]) for (const d of Object.values(buildSchema(p.slug, { stock }))) if (!d.hidden && !/^[A-Z0-9/ ]+$/.test(d.label) && !hi[d.label]) missing.add(d.label);
  for (const a of Object.values(APPS)) if (!/^[A-Z0-9/ -]+$/.test(a.label) && !hi[a.label]) missing.add(a.label);
  assert.deepEqual([...missing], []);
});

test('coerceRow leaves good values alone and validate still checks them', () => {
  const def = buildSchema('general').customers;
  const row = coerceRow(def, { name: 'X', state: '07-Delhi', dob: '2026-01-02' });
  assert.deepEqual(validate(def, row).data.state, '07-Delhi');
  assert.equal(validate(def, row).data.dob, '2026-01-02');
});

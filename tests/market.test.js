import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { database, files, statements } from '../server/db.js';
import { handleApi } from '../server/app.js';
import { todayLocal } from '../shared/money.js';
import { totp } from '../server/totp.js';
import { gstinCheckChar } from '../shared/taxids.js';

const day = (n) => todayLocal(new Date(Date.now() + n * 86400000));
const month = todayLocal().slice(0, 7);
const hmac = async (secret, text) => [...new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function app(extra = {}) {
  const pg = new PGlite();
  for (const s of statements()) await pg.query(s);
  const db = database(async (sql, params) => (await pg.query(sql, params)).rows);
  const sent = [];
  const env = { db, files: files(db), SETUP_TOKEN: 't', SITE_URL: 'https://knightarc.test', ...extra };
  env.fetch = async (url, init) => {
    sent.push({ url, body: JSON.parse(init.body) });
    if (url.includes('payment_links')) return new Response(JSON.stringify({ id: 'plink_1', short_url: 'https://rzp.io/l/x' }), { status: 200 });
    return new Response('{}', { status: 200 });
  };
  let n = 0;
  const client = () => {
    let cookie = '';
    const ip = `10.3.0.${++n}`;
    const call = async (method, path, body, headers = {}) => {
      const res = await handleApi(new Request(`https://x.test/api/${path}`, { method, headers: { cookie, 'x-client-ip': ip, 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), env);
      cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      const type = res.headers.get('content-type') || '';
      return { status: res.status, headers: res.headers, body: type.includes('json') ? await res.json() : await res.text() };
    };
    call.ok = async (...args) => {
      const r = await call(...args);
      assert.ok(r.status < 300, `${args[0]} ${args[1]} → ${r.status} ${JSON.stringify(r.body)}`);
      return r.body;
    };
    return call;
  };
  const platform = client();
  await platform.ok('POST', 'auth/setup', { setupToken: 't', company: 'Us', name: 'F', email: 'f@us.test', password: 'correct-horse-battery' });
  let k = 0;
  const tenant = async (industry, email = `o${++k}@t.test`) => {
    const c = client();
    await c.ok('POST', 'auth/signup', { company: `${industry} co`, industry, name: 'Owner', email, password: 'correct-horse-battery', acceptTerms: true });
    c.email = email;
    return c;
  };
  return { env, db, client, platform, tenant, sent };
}
const tenantId = async (a, i = 0) => (await a.platform.ok('GET', 'platform/overview')).tenants[i].id;
const staff = (n) => ({ name: `S${n}`, email: `s${n}@t.test`, role: 'sales', password: 'correct-horse-battery' });

test('plans: seats capped at the plan maximum; a downgrade locks out the newest extra users', async () => {
  const a = await app();
  const t = await a.tenant('retail');
  assert.equal((await t('POST', 'org/plan', { plan: 'starter', seats: 40 })).status, 400, 'Starter allows 10');
  const id = await tenantId(a);
  assert.equal((await a.platform('PUT', `platform/tenants/${id}`, { plan: 'starter', seats: 40, paidUntil: day(30) })).status, 400);
  await a.platform.ok('PUT', `platform/tenants/${id}`, { plan: 'starter', seats: 3, paidUntil: day(30) });
  await t.ok('POST', 'users', staff(1));
  await t.ok('POST', 'users', staff(2));
  assert.equal((await t('POST', 'users', staff(3))).status, 402, 'seat limit');
  const s2 = a.client();
  await s2.ok('POST', 'auth/login', { email: 's2@t.test', password: 'correct-horse-battery' });
  await a.platform.ok('PUT', `platform/tenants/${id}`, { seats: 2 });
  assert.equal((await s2('GET', 'me')).status, 401, 'the newest extra user is signed out');
  assert.equal((await a.client()('POST', 'auth/login', { email: 's2@t.test', password: 'correct-horse-battery' })).status, 402);
  await a.client().ok('POST', 'auth/login', { email: 's1@t.test', password: 'correct-horse-battery' });
  // Feature gates by plan
  assert.equal((await t('GET', `gst/tally?month=${month}`)).status, 402, 'Tally is Growth and up');
  assert.equal((await t('GET', 'audit')).status, 402, 'audit is Growth and up');
});

test('GSTR-1: B2B, B2CL, B2CS and HSN from invoices and counter bills', async () => {
  const a = await app();
  const t = await a.tenant('msme');
  assert.equal((await t('GET', `gst/gstr1?month=${month}`)).status, 400, 'needs our GSTIN first');
  const ours = `06ABCPE1234F1Z${gstinCheckChar('06ABCPE1234F1Z')}`;
  await t.ok('PUT', 'org', { company: { legalName: 'Shah Traders', gstin: ours } });
  const reg = await t.ok('POST', 'r/customers', { name: 'Neha Traders', gstin: '27AAPFU0939F1ZV' });
  const far = await t.ok('POST', 'r/customers', { name: 'Big Buyer', state: '29-Karnataka' });
  const local = await t.ok('POST', 'r/customers', { name: 'Walk in' });
  const inv = (customerId, price, supplyType, hsn = '1006') => t.ok('POST', 'r/invoices', { docType: 'tax-invoice', customerId, date: todayLocal(), items: [{ desc: 'Rice', hsn, qty: 1, price }], gstRate: 5, supplyType });
  await inv(reg.id, 10000, 'inter');
  await inv(far.id, 200000, 'inter');
  await inv(local.id, 1000, 'intra', '');
  await t.ok('POST', 'r/invoices', { docType: 'proforma', customerId: local.id, date: todayLocal(), items: [{ desc: 'X', qty: 1, price: 999 }], gstRate: 5 });
  const item = await t.ok('POST', 'r/products', { name: 'Oil', price: 118, gstRate: 18, hsn: '1512', stock: 10 });
  await t.ok('POST', 'x/sale', { items: [{ productId: item.id, qty: 2 }] });
  const r = await t.ok('GET', `gst/gstr1?month=${month}`);
  assert.equal(r.summary.b2b.count, 1);
  assert.equal(r.summary.b2b.taxable, 10000);
  assert.equal(r.summary.b2cl.count, 1, 'inter-state above ₹1 lakh to an unregistered buyer');
  assert.equal(r.summary.b2cs.taxable, 1000 + 200);
  assert.equal(r.summary.tax.igst, 500 + 10000);
  assert.equal(r.summary.tax.cgst, 25 + 18);
  assert.equal(r.summary.missingHsn, 1);
  assert.match(r.files['b2b.csv'], /27AAPFU0939F1ZV,Neha Traders,IN\/.*,27-Maharashtra,N,,Regular B2B,,5,10000,0/);
  assert.match(r.files['b2cl.csv'], /29-Karnataka/);
  assert.match(r.files['hsn.csv'], /1512,Oil,NOS-NUMBERS,2,236,18,200,0,18,18,0/);

  // Tally (the trial includes Growth features)
  const x = await t('GET', `gst/tally?month=${month}`);
  assert.equal(x.status, 200);
  assert.equal(x.headers.get('x-vouchers'), '4', 'three tax invoices and one bill; proformas are left out');
  assert.match(x.body, /<VOUCHER VCHTYPE="Sales" ACTION="Create">/);
  assert.match(x.body, /<LEDGERNAME>Output IGST<\/LEDGERNAME><ISDEEMEDPOSITIVE>No<\/ISDEEMEDPOSITIVE><AMOUNT>500.00<\/AMOUNT>/);
  assert.match(x.body, /<LEDGER NAME="Neha Traders" ACTION="Create">/);
});

test('two-step sign-in: setup, sign-in needs a code, recovery codes work once', async () => {
  const a = await app();
  const t = await a.tenant('general', 'mfa@t.test');
  const { secret } = await t.ok('POST', 'auth/2fa', { step: 'start' });
  assert.equal((await t('POST', 'auth/2fa', { step: 'confirm', code: '000000' })).status, 400);
  const { recovery } = await t.ok('POST', 'auth/2fa', { step: 'confirm', code: await totp(secret) });
  assert.equal(recovery.length, 8);
  assert.equal((await t.ok('GET', 'me')).user.twoFactor, true);
  const c = a.client();
  const first = await c.ok('POST', 'auth/login', { email: 'mfa@t.test', password: 'correct-horse-battery' });
  assert.equal(first.needCode, true);
  assert.equal((await c('GET', 'me')).status, 401, 'no session before the code');
  assert.equal((await c('POST', 'auth/login', { email: 'mfa@t.test', password: 'correct-horse-battery', code: '123456' })).status, 401);
  await c.ok('POST', 'auth/login', { email: 'mfa@t.test', password: 'correct-horse-battery', code: recovery[0] });
  await c.ok('GET', 'me');
  assert.equal((await a.client()('POST', 'auth/login', { email: 'mfa@t.test', password: 'correct-horse-battery', code: recovery[0] })).status, 401, 'each recovery code works once');
  // The platform can reset a locked-out owner, which also clears two-step sign-in.
  await a.platform.ok('PUT', `platform/tenants/${await tenantId(a)}`, { resetOwner: true });
  assert.equal((await a.db.one("SELECT mfa FROM users WHERE email = 'mfa@t.test'")).mfa, null);
});

test('Razorpay: payment link, signed webhook activates once and raises our invoice', async () => {
  const a = await app({ RAZORPAY_KEY_ID: 'rzp_test', RAZORPAY_KEY_SECRET: 'sec', RAZORPAY_WEBHOOK_SECRET: 'whsec' });
  const t = await a.tenant('retail');
  await t.ok('POST', 'org/plan', { plan: 'growth', seats: 4, cycle: 'monthly', extraStorageGb: 2 });
  const me = await t.ok('GET', 'me');
  assert.equal(me.org.planRequest.pay.url, 'https://rzp.io/l/x');
  const sentLink = a.sent.find((s) => s.url.includes('payment_links')).body;
  const expected = 899 * 1.25 * 4 + 2 * 20 * 1.25;
  assert.equal(sentLink.amount, Math.round(expected * 100), 'the amount comes from our price, not the browser');
  const event = (amountPaid) => JSON.stringify({ event: 'payment_link.paid', payload: { payment_link: { entity: { id: 'plink_1', amount_paid: amountPaid, notes: sentLink.notes } }, payment: { entity: { id: 'pay_1', amount: amountPaid } } } });
  const hook = (body, sig) => a.client()('POST', 'hooks/razorpay', body, { 'x-razorpay-signature': sig });
  assert.equal((await hook(event(sentLink.amount), 'bad')).status, 401);
  assert.equal((await hook(event(100), await hmac('whsec', event(100)))).status, 400, 'underpayment refused');
  const ok = await hook(event(sentLink.amount), await hmac('whsec', event(sentLink.amount)));
  assert.equal(ok.status, 200);
  assert.ok(ok.body.invoice);
  const after = await t.ok('GET', 'me');
  assert.equal(after.entitlement.state, 'active');
  assert.equal(after.entitlement.seats, 4);
  assert.equal((await hook(event(sentLink.amount), await hmac('whsec', event(sentLink.amount)))).body.duplicate, true, 'paid once only');
  assert.equal((await a.platform.ok('GET', 'r/invoices')).items.length, 1);
});

test('email: forgot-password link resets the password; daily job sends trial and morning emails', async () => {
  const a = await app({ RESEND_API_KEY: 're_test', EMAIL_FROM: 'KnightArc <hi@knightarc.test>', CRON_SECRET: 'cron' });
  const t = await a.tenant('retail', 'reset@t.test');
  await a.client().ok('POST', 'auth/forgot', { email: 'reset@t.test' });
  const mail = a.sent.find((s) => s.url.includes('resend') && /Reset/.test(s.body.subject));
  assert.deepEqual(mail.body.to, ['reset@t.test']);
  const token = mail.body.text.match(/token=([a-f0-9]{64})/)[1];
  await a.client().ok('POST', 'auth/reset', { token, password: 'a-brand-new-password' });
  assert.equal((await a.client()('POST', 'auth/reset', { token, password: 'another-new-password' })).status, 400, 'links work once');
  await a.client().ok('POST', 'auth/login', { email: 'reset@t.test', password: 'a-brand-new-password' });
  assert.equal((await t('GET', 'me')).status, 401, 'old sessions end');
  await a.client().ok('POST', 'auth/forgot', { email: 'nobody@t.test' });

  const c = await a.tenant('general', 'morning@t.test');
  await c.ok('POST', 'r/tasks', { title: 'Call the bank' });
  await a.platform.ok('PUT', `platform/tenants/${await tenantId(a, 0)}`, { trialEnds: day(3) });
  assert.equal((await a.client()('GET', 'cron/daily')).status, 401);
  a.sent.length = 0;
  const run = await a.client().ok('GET', 'cron/daily', undefined, { authorization: 'Bearer cron' });
  assert.ok(run.sent >= 2);
  const subjects = a.sent.map((s) => s.body.subject);
  assert.ok(subjects.some((s) => /trial ends in 3 days/.test(s)));
  assert.ok(subjects.some((s) => /moves today/.test(s)));
});

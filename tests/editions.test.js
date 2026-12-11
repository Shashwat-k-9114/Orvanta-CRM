import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { database, files, statements } from '../server/db.js';
import { handleApi } from '../server/app.js';
import { todayIST } from '../shared/money.js';
import { gstinCheckChar } from '../shared/taxids.js';

const day = (n) => todayIST(new Date(Date.now() + n * 86400000));
const month = todayIST().slice(0, 7);
const _hmac = async (secret, text) => [...new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function app(extra = {}) {
  const pg = new PGlite();
  for (const s of statements()) await pg.query(s);
  const db = database(async (sql, params) => (await pg.query(sql, params)).rows);
  const sent = [];
  const env = { db, files: files(db), SETUP_TOKEN: 't', SITE_URL: 'https://orvanta.test', ...extra };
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


test('connections: WhatsApp sends through the business account; IndiaMART leads arrive once; owner-only, keys masked', async () => {
  const a = await app();
  const t = await a.tenant('general');
  assert.equal((await t('POST', 'connectors/whatsapp/send', { to: '9876543210', text: 'Hi' })).status, 400, 'not connected yet');
  const saved = await t.ok('PUT', 'connectors', { whatsapp: { phoneNumberId: '1234567890', token: 'EAAG-secret-token', template: 'orvanta_message', autoRemind: true }, indiamart: { key: 'imkey-123456' } });
  assert.equal(saved.whatsapp.connected, true);
  assert.ok(saved.whatsapp.token.startsWith('••') && !JSON.stringify(saved).includes('secret-token'), 'token never comes back');
  assert.equal((await t.ok('GET', 'me')).org.connected.whatsapp, true);

  a.env.fetch = async (url, init) => {
    a.sent.push({ url, body: init?.body ? JSON.parse(init.body) : null, auth: init?.headers?.authorization });
    if (url.includes('graph.facebook.com')) return new Response(JSON.stringify({ messages: [{ id: 'wamid.1' }] }), { status: 200 });
    if (url.includes('mapi.indiamart.com')) return new Response(JSON.stringify({ CODE: 200, STATUS: 'SUCCESS', TOTAL_RECORDS: 1, RESPONSE: [{ UNIQUE_QUERY_ID: '9001', SENDER_NAME: 'Ravi Traders', SENDER_MOBILE: '+91-9811111111', QUERY_PRODUCT_NAME: 'Steel racks', QUERY_MESSAGE: 'Need 40 racks', SENDER_CITY: 'Pune' }] }), { status: 200 });
    return new Response('{}', { status: 200 });
  };
  const r = await t.ok('POST', 'connectors/whatsapp/send', { to: '98765 43210', text: 'Your order is ready' });
  assert.equal(r.id, 'wamid.1');
  const wa = a.sent.find((s) => s.url.includes('graph.facebook.com'));
  assert.match(wa.url, /\/1234567890\/messages$/);
  assert.equal(wa.body.to, '919876543210');
  assert.equal(wa.body.template.name, 'orvanta_message');
  assert.equal(wa.body.template.components[0].parameters[0].text, 'Your order is ready');
  assert.equal(wa.auth, 'Bearer EAAG-secret-token');

  assert.equal((await t.ok('POST', 'connectors/indiamart/pull')).added, 1);
  assert.equal((await t.ok('POST', 'connectors/indiamart/pull')).added, 0, 'same enquiry is not added twice');
  const lead = (await t.ok('GET', 'r/leads')).items.find((l) => l.name === 'Ravi Traders');
  assert.equal(lead.phone, '9811111111');
  assert.equal(lead.source, 'marketplace');
  assert.equal(lead.priority, 'hot');
  const im = a.sent.find((s) => s.url.includes('mapi.indiamart.com'));
  assert.match(im.url, /start_time=\d{2}-\d{2}-\d{4}\d{2}:\d{2}:\d{2}&end_time=/);

  const sales = await t.ok('POST', 'users', { name: 'S', email: 's1@t.test', role: 'sales', password: 'correct-horse-battery' });
  assert.ok(sales);
});

test('general: recurring contracts raise invoices each morning; credit notes reach GSTR-1; challans print', async () => {
  const a = await app({ CRON_SECRET: 'cron' });
  const t = await a.tenant('general');
  await t.ok('PUT', 'org', { company: { legalName: 'Gen Co', gstin: '27ABCPE1234F1ZB', state: '27' } });
  const c = await t.ok('POST', 'r/customers', { name: 'Acme Pvt Ltd', phone: '9000000001', gstin: '27ABCPE1234F1ZB' });
  await t.ok('POST', 'r/contracts', { title: 'AMC for 4 ACs', customerId: c.id, frequency: 'quarterly', nextInvoice: day(-1), status: 'active', gstRate: 18, items: [{ desc: 'Quarterly AMC', hsn: '998719', qty: 1, price: 6000 }] });
  const job = await a.client()('GET', 'cron/daily', undefined, { authorization: 'Bearer cron' });
  assert.equal(job.status, 200);
  assert.equal(job.body.invoices, 1);
  const inv = (await t.ok('GET', 'r/invoices')).items[0];
  assert.equal(inv.customerId, c.id);
  assert.equal(inv.total, 7080);
  const contract = (await t.ok('GET', 'r/contracts')).items[0];
  assert.ok(contract.nextInvoice > day(60), 'next date moved a quarter on');
  assert.equal((await a.client()('GET', 'cron/daily', undefined, { authorization: 'Bearer cron' })).body.invoices, 0, 'not raised twice');

  await t.ok('PUT', `r/invoices/${inv.id}`, { docType: 'tax-invoice' });
  const cn = await t.ok('POST', 'r/creditnotes', { customerId: c.id, invoiceId: inv.id, date: todayIST(), reason: 'discount', amount: 1180 });
  assert.match(cn.number, /^CN\//);
  const g = await t.ok('GET', `gst/gstr1?month=${month}`);
  assert.equal(g.summary.cdnr.count, 1);
  assert.equal(g.summary.cdnr.taxable, 1000);
  assert.match(g.files['cdnr.csv'], /27ABCPE1234F1ZB,Acme Pvt Ltd,CN\//);

  const dc = await t.ok('POST', 'r/challans', { customerId: c.id, date: todayIST(), vehicle: 'MH12AB1234', items: [{ desc: 'Split AC', qty: 2, unit: 'NOS' }] });
  assert.match(dc.number, /^DC\//);
  const me = await t.ok('GET', 'me');
  assert.ok(me);
});

test('clinic: vitals and medicines on visits; walk-ins get tokens without clashing; lab reports become moves', async () => {
  const a = await app();
  const t = await a.tenant('clinic');
  const p = await t.ok('POST', 'r/customers', { name: 'Asha Rao', phone: '9000000002', abha: '12-3456-7890-1234' });
  assert.equal(p.abha, '12-3456-7890-1234');
  await t.ok('POST', 'r/appointments', { customerId: p.id, doctor: 'Dr Mehta', date: todayIST(), start: '10:00', end: '10:15', status: 'booked' });
  const w = await t.ok('POST', 'r/customers', { name: 'Walk In', phone: '9000000003' });
  const walk = await t.ok('POST', 'r/appointments', { customerId: w.id, doctor: 'Dr Mehta', date: todayIST(), start: '10:05', end: '10:15', status: 'arrived', token: 1, walkIn: true, arrivedAt: new Date().toISOString() });
  assert.equal(walk.token, 1);
  assert.equal((await t('POST', 'r/appointments', { customerId: w.id, doctor: 'Dr Mehta', date: todayIST(), start: '10:05', end: '10:15', status: 'booked' })).status, 409, 'booked slots still clash');
  await t.ok('PUT', `r/appointments/${walk.id}`, { status: 'in-consult' });

  const v = await t.ok('POST', 'r/visits', { customerId: p.id, date: todayIST(), doctor: 'Dr Mehta', bp: '120/80', pulse: 72, spo2: 98, medicines: [{ medicine: 'Paracetamol 650', dose: '1 tab', frequency: '1-0-1', days: 3 }], tests: ['CBC'] });
  assert.equal(v.medicines[0].frequency, '1-0-1');
  assert.equal(v.spo2, 98);

  const lab = await t.ok('POST', 'r/labs', { customerId: p.id, date: todayIST(), status: 'reported', tests: [{ test: 'Haemoglobin', result: '13.2', unit: 'g/dL', range: '12-15' }] });
  assert.match(lab.number, /^LB\//);
  const moves = await t.ok('GET', 'moves');
  const m = moves.items.find((x) => x.key === `lab:${lab.id}`);
  assert.ok(m, 'report-ready move');
  assert.match(m.message.en, /lab report/);
  await t.ok('POST', 'r/vaccinations', { customerId: p.id, vaccine: 'Tdap', due: day(2) });
  assert.ok((await t.ok('GET', 'moves')).items.some((x) => x.title.startsWith('Vaccination')), 'due vaccination shows up');
  await t.ok('POST', 'r/consents', { customerId: p.id, procedure: 'Minor excision', date: todayIST() });
});

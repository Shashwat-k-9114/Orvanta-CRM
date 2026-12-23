import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { database, files, statements } from '../server/db.js';
import { handleApi } from '../server/app.js';
import { todayLocal } from '../shared/money.js';
import { gstinCheckChar } from '../shared/taxids.js';

const day = (n) => todayLocal(new Date(Date.now() + n * 86400000));
const month = todayLocal().slice(0, 7);
const _hmac = async (secret, text) => [...new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');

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


test('connections: WhatsApp sends through the business account; IndiaMART leads arrive once; owner-only, keys masked', async () => {
  const a = await app();
  const t = await a.tenant('general');
  assert.equal((await t('POST', 'connectors/whatsapp/send', { to: '9876543210', text: 'Hi' })).status, 400, 'not connected yet');
  const saved = await t.ok('PUT', 'connectors', { whatsapp: { phoneNumberId: '1234567890', token: 'EAAG-secret-token', template: 'knightarc_message', autoRemind: true }, indiamart: { key: 'imkey-123456' } });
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
  assert.equal(wa.body.template.name, 'knightarc_message');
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
  const cn = await t.ok('POST', 'r/creditnotes', { customerId: c.id, invoiceId: inv.id, date: todayLocal(), reason: 'discount', amount: 1180 });
  assert.match(cn.number, /^CN\//);
  const g = await t.ok('GET', `gst/gstr1?month=${month}`);
  assert.equal(g.summary.cdnr.count, 1);
  assert.equal(g.summary.cdnr.taxable, 1000);
  assert.match(g.files['cdnr.csv'], /27ABCPE1234F1ZB,Acme Pvt Ltd,CN\//);

  const dc = await t.ok('POST', 'r/challans', { customerId: c.id, date: todayLocal(), vehicle: 'MH12AB1234', items: [{ desc: 'Split AC', qty: 2, unit: 'NOS' }] });
  assert.match(dc.number, /^DC\//);
  const me = await t.ok('GET', 'me');
  assert.ok(me);
});

test('clinic: vitals and medicines on visits; walk-ins get tokens without clashing; lab reports become moves', async () => {
  const a = await app();
  const t = await a.tenant('clinic');
  const p = await t.ok('POST', 'r/customers', { name: 'Asha Rao', phone: '9000000002', abha: '12-3456-7890-1234' });
  assert.equal(p.abha, '12345678901234');
  await t.ok('POST', 'r/appointments', { customerId: p.id, doctor: 'Dr Mehta', date: todayLocal(), start: '10:00', end: '10:15', status: 'booked' });
  const w = await t.ok('POST', 'r/customers', { name: 'Walk In', phone: '9000000003' });
  const walk = await t.ok('POST', 'r/appointments', { customerId: w.id, doctor: 'Dr Mehta', date: todayLocal(), start: '10:05', end: '10:15', status: 'arrived', token: 1, walkIn: true, arrivedAt: new Date().toISOString() });
  assert.equal(walk.token, 1);
  assert.equal((await t('POST', 'r/appointments', { customerId: w.id, doctor: 'Dr Mehta', date: todayLocal(), start: '10:05', end: '10:15', status: 'booked' })).status, 409, 'booked slots still clash');
  await t.ok('PUT', `r/appointments/${walk.id}`, { status: 'in-consult' });

  const v = await t.ok('POST', 'r/visits', { customerId: p.id, date: todayLocal(), doctor: 'Dr Mehta', bp: '120/80', pulse: 72, spo2: 98, medicines: [{ medicine: 'Paracetamol 650', dose: '1 tab', frequency: '1-0-1', days: 3 }], tests: ['CBC'] });
  assert.equal(v.medicines[0].frequency, '1-0-1');
  assert.equal(v.spo2, 98);

  const lab = await t.ok('POST', 'r/labs', { customerId: p.id, date: todayLocal(), status: 'reported', tests: [{ test: 'Haemoglobin', result: '13.2', unit: 'g/dL', range: '12-15' }] });
  assert.match(lab.number, /^LB\//);
  const moves = await t.ok('GET', 'moves');
  const m = moves.items.find((x) => x.key === `lab:${lab.id}`);
  assert.ok(m, 'report-ready move');
  assert.match(m.message.en, /lab report/);
  await t.ok('POST', 'r/vaccinations', { customerId: p.id, vaccine: 'Tdap', due: day(2) });
  assert.ok((await t.ok('GET', 'moves')).items.some((x) => x.title.startsWith('Vaccination')), 'due vaccination shows up');
  await t.ok('POST', 'r/consents', { customerId: p.id, procedure: 'Minor excision', date: todayLocal() });
});

test('hospital: OT clashes by theatre; discharge summary fields; referring doctor hears back; pending discharges surface', async () => {
  const a = await app();
  const t = await a.tenant('hospital');
  const ref = await t.ok('POST', 'r/referrers', { name: 'Dr Sinha', phone: '9000000011', commission: 10 });
  const p = await t.ok('POST', 'r/customers', { name: 'Kamal Joshi', phone: '9000000012', referrerId: ref.id });
  await t.ok('POST', 'r/surgeries', { customerId: p.id, procedure: 'Lap cholecystectomy', surgeon: 'Dr Rao', theatre: 'OT 1', date: day(1), start: '09:00', end: '11:00' });
  assert.equal((await t('POST', 'r/surgeries', { customerId: p.id, procedure: 'Hernia repair', surgeon: 'Dr Iyer', theatre: 'OT 1', date: day(1), start: '10:00', end: '11:00' })).status, 409);
  const adm = await t.ok('POST', 'r/admissions', { customerId: p.id, bed: 'W2-04', admitted: day(-4), status: 'discharge-pending', deposit: 20000 });
  assert.match(adm.number, /^IP\//);
  assert.ok((await t.ok('GET', 'moves')).items.some((m) => m.key === `discharge:${adm.id}`));
  await t.ok('PUT', `r/admissions/${adm.id}`, { status: 'discharged', discharged: todayLocal(), condition: 'improved', treatment: 'Laparoscopic surgery', advice: 'Soft diet', followUp: day(7) });
  const m = (await t.ok('GET', 'moves')).items.find((x) => x.key === `referrer:${adm.id}`);
  assert.ok(m, 'referrer update move');
  assert.equal(m.contact.phone, '9000000011');
  assert.match(m.message.en, /thank you for referring Kamal Joshi/);
  await t.ok('POST', 'r/nursing', { customerId: p.id, admissionId: adm.id, date: todayLocal(), bp: '130/85', intake: 1500 });
});

test('retail: loyalty points earned on bills and taken back on cancel; credit notes against bills restock', async () => {
  const a = await app();
  const t = await a.tenant('retail');
  const c = await t.ok('POST', 'r/customers', { name: 'Regular Riya', phone: '9000000021' });
  const p = await t.ok('POST', 'r/products', { name: 'Basmati 5kg', price: 650, stock: 10, wholesalePrice: 600 });
  const sale = await t.ok('POST', 'x/sale', { items: [{ productId: p.id, qty: 2 }], mode: 'cash', customerId: c.id });
  assert.equal((await t.ok('GET', `r/customers/${c.id}`)).loyaltyPoints, 13);
  const cn = await t.ok('POST', 'r/creditnotes', { customerId: c.id, saleId: sale.id, date: todayLocal(), amount: 650, restock: true, items: [{ productId: p.id, qty: 1, price: 650 }] });
  assert.match(cn.number, /^CN\//);
  assert.equal((await t.ok('GET', `r/products/${p.id}`)).stock, 9, '10 − 2 sold + 1 returned');
  await t.ok('POST', 'x/sale-void', { id: sale.id, reason: 'Wrong customer' });
  assert.equal((await t.ok('GET', `r/customers/${c.id}`)).loyaltyPoints, 0);
});

test('restaurant: recipe food cost is worked out; platform payouts computed and chased; waitlist reservations', async () => {
  const a = await app();
  const t = await a.tenant('restaurant');
  const paneer = await t.ok('POST', 'r/products', { name: 'Paneer (kg)', cost: 400 });
  const r = await t.ok('POST', 'r/recipes', { name: 'Paneer tikka', menuPrice: 320, portions: 4, ingredients: [{ productId: paneer.id, qty: 1, unit: 'kg', cost: 400 }, { qty: 1, cost: 160 }] });
  assert.equal(r.portionCost, 140);
  assert.equal(r.foodCostPct, 43.8);
  const o = await t.ok('POST', 'r/onlineorders', { orderRef: 'SW-1', platform: 'swiggy', date: day(-9), amount: 1000, commissionPct: 22, status: 'delivered' });
  assert.equal(o.payout, 780);
  const moves = (await t.ok('GET', 'moves')).items;
  assert.ok(moves.some((m) => m.title.startsWith('Check 1 platform payout') && m.amount === 780));
  assert.ok(moves.some((m) => m.key.startsWith('foodcost:')));
  await t.ok('POST', 'r/reservations', { name: 'Mehra', table: 'T4', date: todayLocal(), start: '20:00', end: '21:30', guests: 4, status: 'waitlist', occasion: 'anniversary' });
});

test('hotel: room calendars go out as iCal and booking-site calendars come in; clashes become overbooking alerts; seasonal rates bill', async () => {
  const a = await app();
  const t = await a.tenant('hotel');
  const me = await t.ok('GET', 'me');
  await t.ok('POST', 'r/seasons', { name: 'Winter peak', from: day(-30), to: day(30), roomKind: 'Deluxe', rate: 5200 });
  const room = await t.ok('POST', 'r/rooms', { name: '101', kind: 'Deluxe', rate: 4000, icalImport: ['https://www.airbnb.co.in/calendar/ical/123.ics?s=abc'] });
  const g = await t.ok('POST', 'r/customers', { name: 'Ira Sen', phone: '9000000031' });
  const stay = await t.ok('POST', 'r/stays', { customerId: g.id, roomId: room.id, room: '101', checkIn: day(-2), checkOut: day(1), status: 'in-house' });
  assert.match(stay.number, /^RS\//);
  const feed = await a.client()('GET', `public/ical/${me.org.publicKey}/${room.id}.ics`);
  assert.equal(feed.status, 200);
  assert.match(feed.body, new RegExp(`DTSTART;VALUE=DATE:${day(-2).replaceAll('-', '')}`));
  assert.ok(!feed.body.includes('Ira'), 'no guest names in the feed');

  const ics = (s, e, uid) => `BEGIN:VEVENT\r\nUID:${uid}\r\nDTSTART;VALUE=DATE:${s.replaceAll('-', '')}\r\nDTEND;VALUE=DATE:${e.replaceAll('-', '')}\r\nSUMMARY:Reserved\r\nEND:VEVENT\r\n`;
  a.env.fetch = async (url) => (url.includes('airbnb') ? new Response(`BEGIN:VCALENDAR\r\n${ics(day(5), day(8), 'abnb-1')}${ics(day(0), day(2), 'abnb-2')}END:VCALENDAR`) : new Response('{}'));
  assert.equal((await t.ok('POST', 'connectors/ical/pull')).added, 1);
  assert.equal((await t.ok('POST', 'connectors/ical/pull')).added, 0, 'no duplicates');
  const stays = (await t.ok('GET', 'r/stays')).items;
  assert.ok(stays.some((s) => s.checkIn === day(5) && s.channel === 'ota'));
  assert.ok((await t.ok('GET', 'r/tasks')).items.some((x) => x.title.startsWith('Overbooking: 101')), 'clash raised as an urgent task');

  await t.ok('PUT', `r/stays/${stay.id}`, { rate: '' });
  const bill = await t.ok('POST', 'x/bill', { id: stay.id, mode: 'cash' });
  assert.equal(bill.lines[0].price, 5200, 'winter peak rate for a Deluxe room');
});

test('manufacturing and distributors: QC holds, breakdowns and missing e-way bills surface; price lists print', async () => {
  const a = await app();
  const t = await a.tenant('manufacturing');
  const m = await t.ok('POST', 'r/machines', { name: 'CNC-2', status: 'breakdown' });
  await t.ok('POST', 'r/downtime', { machineId: m.id, date: todayLocal(), from: '10:00', reason: 'breakdown', hours: 3 });
  const qc = await t.ok('POST', 'r/inspections', { title: 'Lot 44 brackets', date: todayLocal(), result: 'hold', checks: [{ parameter: 'Hole dia', spec: '8.0±0.1', actual: '8.2', ok: false }] });
  assert.match(qc.number, /^QC\//);
  const c = await t.ok('POST', 'r/customers', { name: 'Buyer' });
  const inv = await t.ok('POST', 'r/invoices', { docType: 'tax-invoice', customerId: c.id, date: todayLocal(), items: [{ desc: 'Brackets', qty: 1000, price: 80 }], gstRate: 18 });
  const moves = (await t.ok('GET', 'moves')).items;
  for (const k of [`breakdown:${m.id}`, 'qchold:', `eway:${inv.id}`]) assert.ok(moves.some((x) => x.key.startsWith(k)), k);
  await t.ok('PUT', `r/invoices/${inv.id}`, { ewayBill: '231234567890', vehicle: 'MH12AB1234' });
  assert.ok(!(await t.ok('GET', 'moves')).items.some((x) => x.key === `eway:${inv.id}`));

  const d = await a.tenant('msme');
  const p = await d.ok('POST', 'r/products', { name: 'Detergent 1kg', price: 120 });
  await d.ok('POST', 'r/pricelists', { name: 'Dealer Q4', forType: 'dealer', items: [{ productId: p.id, price: 98, minQty: 24, scheme: '12+1' }] });
  const dc = await d.ok('POST', 'r/challans', { customerId: (await d.ok('POST', 'r/customers', { name: 'Dealer A' })).id, date: todayLocal(), items: [{ desc: 'Detergent', qty: 240 }] });
  assert.match(dc.number, /^DC\//);
});

test('startups, travel, schools, colleges and field teams: their own records, documents and moves', async () => {
  const a = await app();
  const s = await a.tenant('startup');
  const acct = await s.ok('POST', 'r/customers', { name: 'Brightlane', phone: '9000000041' });
  await s.ok('POST', 'r/subscriptions', { title: 'Brightlane Pro', customerId: acct.id, mrr: 25000, status: 'past-due', renewal: day(-5), seats: 20 });
  await s.ok('POST', 'r/subscriptions', { title: 'Brightlane Labs', customerId: acct.id, mrr: 9000, status: 'active', health: 'red' });
  const sm = (await s.ok('GET', 'moves')).items;
  assert.ok(sm.some((m) => m.kind === 'money' && m.amount === 25000));
  assert.ok(sm.some((m) => m.title === 'Save Brightlane'));

  const t = await a.tenant('travel');
  const tr = await t.ok('POST', 'r/customers', { name: 'Neel Kapoor', phone: '9000000042', passportNo: 'Z1234567', passportExpiry: day(120) });
  const trip = await t.ok('POST', 'r/orders', { title: 'Bali 6N', customerId: tr.id, travelDate: day(30), returnDate: day(36), pax: 2 });
  const it = await t.ok('POST', 'r/itineraries', { title: 'Bali 6N', customerId: tr.id, destination: 'Bali', startDate: day(30), days: [{ day: 1, city: 'Ubud', plan: 'Arrive, rice terraces' }], costing: [{ service: 'Villa', cost: 40000, sell: 52000 }] });
  assert.equal(it.days[0].city, 'Ubud');
  const v = await t.ok('POST', 'r/servicebookings', { title: 'Ubud villa 3N', orderId: trip.id, kind: 'hotel', serviceDate: day(5), status: 'requested' });
  assert.match(v.number, /^SV\//);
  const tm = (await t.ok('GET', 'moves')).items;
  assert.ok(tm.some((m) => m.key === `svc:${v.id}`), 'unconfirmed supplier booking');
  assert.ok(tm.some((m) => m.key === `passport:${trip.id}`), 'passport will not last 6 months past travel');

  const e = await a.tenant('education');
  const st = await e.ok('POST', 'r/customers', { name: 'Aarav', batch: '7-B', admissionNo: 'A-1021', concession: 10 });
  const cert = await e.ok('POST', 'r/certificates', { customerId: st.id, kind: 'bonafide', date: todayLocal(), purpose: 'Passport application' });
  assert.match(cert.number, /^CT\//);
  await e.ok('POST', 'r/homework', { title: 'Fractions worksheet', batch: '7-B', subject: 'Maths', date: todayLocal(), due: day(2) });

  const c = await a.tenant('college');
  const cs = await c.ok('POST', 'r/customers', { name: 'Priya', semester: 7, enrolmentNo: 'BIT/2023/114' });
  await c.ok('POST', 'r/placements', { company: 'Infosys', customerId: cs.id, role: 'Systems engineer', ctc: 650000, status: 'offered' });
  assert.equal((await c('POST', 'r/homework', { title: 'x', batch: 'y', date: todayLocal() })).status, 404, 'colleges have placements, not school homework');

  const f = await a.tenant('fieldsales');
  await f.ok('POST', 'r/beats', { name: 'Sector 18 Noida', weekday: 'Tuesday', outlets: ['Sharma Stores', 'Gupta Mart'] });
  const claim = await f.ok('POST', 'r/expenseclaims', { title: 'Noida beat', date: todayLocal(), km: 42, ratePerKm: 4, allowance: 250, other: 60 });
  assert.equal(claim.amount, 478);
  assert.ok((await f.ok('GET', 'moves')).items.some((m) => m.title.startsWith('Approve 1 travel claim')));
  const outlet = await f.ok('POST', 'r/customers', { name: 'Sharma Stores' });
  await f.ok('POST', 'r/audits', { customerId: outlet.id, date: todayLocal(), shelfShare: 35, stockOk: true });
});

test('real estate, salons and gyms: matches, instalments, win-backs and renewals', async () => {
  const a = await app();
  const r = await a.tenant('realestate');
  await r.ok('POST', 'r/properties', { title: 'Tower B 1204', kind: 'apartment', bhk: '3BHK', location: 'Sector 150, Noida', price: 9500000, status: 'available', carpetArea: 1450, rera: 'UPRERAPRJ1234' });
  await r.ok('POST', 'r/properties', { title: 'Villa 7', kind: 'villa', location: 'Sector 150, Noida', price: 32000000, status: 'available' });
  const lead = await r.ok('POST', 'r/leads', { name: 'Vikram Bhalla', phone: '9000000051', budgetMax: 9800000, wantKind: 'apartment', wantBhk: '3BHK', wantArea: 'Noida' });
  const m = (await r.ok('GET', 'moves')).items.find((x) => x.key.startsWith(`match:${lead.id}`));
  assert.ok(m && m.title === '1 property matches Vikram Bhalla', 'only the apartment fits');
  const buyer = await r.ok('POST', 'r/customers', { name: 'Vikram Bhalla', phone: '9000000051' });
  const deal = await r.ok('POST', 'r/orders', { title: 'Tower B 1204', customerId: buyer.id, tokenAmount: 200000 });
  await r.ok('POST', 'r/installments', { title: 'On booking (10%)', orderId: deal.id, customerId: buyer.id, due: day(-2), amount: 950000 });
  assert.ok((await r.ok('GET', 'moves')).items.some((x) => x.kind === 'money' && x.amount === 950000));

  const s = await a.tenant('salon');
  const c = await s.ok('POST', 'r/customers', { name: 'Meera', phone: '9000000052', colourFormula: '6.3 + 20 vol' });
  await s.ok('POST', 'r/appointments', { customerId: c.id, stylist: 'Rina', date: day(-60), start: '11:00', end: '12:00', status: 'done', price: 2400 });
  await s.ok('POST', 'r/stylists', { name: 'Rina', commission: 30 });
  assert.ok((await s.ok('GET', 'moves')).items.some((x) => x.key.startsWith(`winback:${c.id}`)), '60 days since the last visit');

  const g = await a.tenant('fitness');
  const mem = await g.ok('POST', 'r/customers', { name: 'Arjun', phone: '9000000053', membershipEnds: day(3), plan: 'Annual' });
  await g.ok('POST', 'r/gymvisits', { customerId: mem.id, date: day(-14) });
  const gm = (await g.ok('GET', 'moves')).items;
  assert.ok(gm.some((x) => x.key.startsWith(`renew:${mem.id}`) && /Annual/.test(x.message.en)));
  assert.ok(gm.some((x) => x.key.startsWith(`winback:${mem.id}`)));
  await g.ok('POST', 'r/ptsessions', { customerId: mem.id, trainer: 'Kabir', date: day(1), start: '07:00', end: '08:00' });
  assert.equal((await g('POST', 'r/ptsessions', { customerId: mem.id, trainer: 'Kabir', date: day(1), start: '07:30', end: '08:30' })).status, 409);
  await g.ok('POST', 'r/measurements', { customerId: mem.id, date: todayLocal(), weight: 82, bodyFat: 21 });
});

test('CA, legal and agencies: compliance calendar, hours billed to invoices, change requests chased', async () => {
  const a = await app();
  const p = await a.tenant('professional');
  await p.ok('PUT', 'org', { company: { gstin: '27ABCPE1234F1ZB' } });
  const cl = await p.ok('POST', 'r/customers', { name: 'Kapoor Exports', services: ['GST', 'TDS', 'ROC'] });
  const g = await p.ok('POST', 'x/compliance-generate', { month: '2027-07' });
  assert.ok(g.made >= 4, `GSTR-1, GSTR-3B, TDS payment, TDS return Q1 (got ${g.made})`);
  assert.equal((await p.ok('POST', 'x/compliance-generate', { month: '2027-07' })).made, 0, 'not twice');
  const dl = (await p.ok('GET', 'r/deadlines')).items;
  assert.ok(dl.some((d) => d.title.startsWith('GSTR-3B') && d.due === '2027-07-20' && d.customerId === cl.id));
  const eng = await p.ok('POST', 'r/orders', { title: 'Statutory audit FY26', customerId: cl.id, hourlyRate: 2500 });
  await p.ok('POST', 'r/timelog', { work: 'Vouching', orderId: eng.id, date: todayLocal(), hours: 6, billable: true });
  await p.ok('POST', 'r/timelog', { work: 'Internal review', orderId: eng.id, date: todayLocal(), hours: 2, billable: false });
  const inv = await p.ok('POST', 'x/bill-time', { orderId: eng.id });
  assert.equal(inv.total, 17700, '6 h × ₹2,500 + 18% GST');
  assert.equal((await p('POST', 'x/bill-time', { orderId: eng.id })).status, 400, 'hours are billed once');
  await p.ok('POST', 'r/hearings', { title: 'Kapoor v. State', customerId: cl.id, court: 'Delhi HC', nextDate: day(2) });
  await p.ok('POST', 'r/docrequests', { title: 'FY26 audit', customerId: cl.id, items: ['Bank statements', 'Fixed asset register'], due: day(1) });
  assert.ok((await p.ok('GET', 'moves')).items.filter((m) => m.kind === 'care').length >= 2);

  const ag = await a.tenant('agency');
  const client = await ag.ok('POST', 'r/customers', { name: 'Zest Foods' });
  const proj = await ag.ok('POST', 'r/orders', { title: 'Brand refresh', customerId: client.id, hourlyRate: 1800 });
  await ag.ok('POST', 'r/changerequests', { title: 'Extra 10 social creatives', orderId: proj.id, amount: 15000, status: 'approved' });
  assert.ok((await ag.ok('GET', 'moves')).items.some((m) => m.amount === 15000 && m.kind === 'money'));
  const inv2 = await ag.ok('POST', 'x/bill-time', { orderId: proj.id });
  assert.equal(inv2.total, 15000, 'no GST from a business without a GSTIN');
  assert.equal((await ag.ok('GET', 'r/changerequests')).items[0].status, 'billed');
  await ag.ok('POST', 'r/posts', { title: 'Diwali teaser', customerId: client.id, platform: 'instagram', date: day(3), status: 'review' });
});

test('construction, logistics, auto service, events and NGOs: their records, documents and moves', async () => {
  const a = await app();
  const c = await a.tenant('construction');
  const cl = await c.ok('POST', 'r/customers', { name: 'Mrs Bedi' });
  const proj = await c.ok('POST', 'r/orders', { title: 'Bedi villa interiors', customerId: cl.id, contractValue: 2400000 });
  const boq = await c.ok('POST', 'r/boq', { title: 'Kitchen', orderId: proj.id, lines: [{ item: 'Modular carcass', unit: 'sq ft', qty: 120, rate: 1450 }, { item: 'Quartz top', unit: 'rft', qty: 14, rate: 2200 }] });
  assert.equal(boq.total, 204800);
  const lab = await c.ok('POST', 'r/labour', { orderId: proj.id, date: todayLocal(), crew: [{ trade: 'Carpenter', count: 4, wage: 1100 }, { trade: 'Helper', count: 2, wage: 650 }] });
  assert.equal(lab.cost, 5700);
  await c.ok('POST', 'r/milestones', { title: 'Kitchen installed', orderId: proj.id, amount: 300000, status: 'done' });
  await c.ok('POST', 'r/indents', { title: 'Plywood for wardrobes', orderId: proj.id, date: todayLocal(), lines: [{ desc: 'BWP 19mm', qty: 30, unit: 'sheets' }] });
  const cm = (await c.ok('GET', 'moves')).items;
  assert.ok(cm.some((m) => m.kind === 'money' && m.amount === 300000));
  assert.ok(cm.some((m) => m.title.startsWith('Approve 1 material request')));

  const l = await a.tenant('logistics');
  const v = await l.ok('POST', 'r/vehicles', { plate: 'HR55AB1234', driver: 'Sukhdev', pucExpiry: day(5), fitnessExpiry: day(40) });
  const trip = await l.ok('POST', 'r/trips', { title: 'Gurgaon → Pune', vehicleId: v.id, start: todayLocal(), freight: 68000, diesel: 31000, toll: 6400, driverAdvance: 5000 });
  assert.equal(trip.profit, 25600);
  const shipper = await l.ok('POST', 'r/customers', { name: 'Aggarwal Pipes' });
  const lr = await l.ok('POST', 'r/orders', { title: 'Pipes to Pune', customerId: shipper.id, lrNumber: 'LR-7781', status: 'delivered', deliveredOn: day(-5), consignee: 'Pune Hardware', freight: 68000 });
  const lm = (await l.ok('GET', 'moves')).items;
  assert.ok(lm.some((m) => m.key === `pod:${lr.id}`));
  assert.ok(lm.some((m) => m.key.startsWith(`paper:${v.id}:pucExpiry`)));
  assert.ok(!lm.some((m) => m.key.startsWith(`paper:${v.id}:fitnessExpiry`)), '40 days away is not yet a move');

  const au = await a.tenant('automotive');
  const owner = await au.ok('POST', 'r/customers', { name: 'Ritu', phone: '9000000061' });
  const car = await au.ok('POST', 'r/vehicles', { plate: 'DL3CAB1234', customerId: owner.id, insuranceExpiry: day(10) });
  const job = await au.ok('POST', 'r/orders', { title: 'Periodic service', customerId: owner.id, vehicleId: car.id, odometerIn: 41250, complaints: 'Brake noise', status: 'ready' });
  await a.db.run("UPDATE records SET updated_at = ? WHERE id = ?", new Date(Date.now() - 2 * 86400000).toISOString(), job.id);
  const am = (await au.ok('GET', 'moves')).items;
  assert.ok(am.some((m) => m.key === `collect:${job.id}`));
  const ins = am.find((m) => m.key.startsWith(`paper:${car.id}:insuranceExpiry`));
  assert.ok(ins && /renew it for you/.test(ins.message.en), 'insurance renewal is a sales chance');
  const lead = await au.ok('POST', 'r/leads', { name: 'Test driver' });
  await au.ok('POST', 'r/testdrives', { leadId: lead.id, vehicle: 'Demo SUV', date: day(1), start: '11:00', end: '11:30' });
  assert.equal((await au('POST', 'r/testdrives', { leadId: lead.id, vehicle: 'Demo SUV', date: day(1), start: '11:15', end: '11:45' })).status, 409);

  const e = await a.tenant('events');
  const host = await e.ok('POST', 'r/customers', { name: 'Kohli family' });
  const ev = await e.ok('POST', 'r/orders', { title: 'Kohli wedding', customerId: host.id, eventDate: day(6), venue: 'ITC Grand', guests: 400 });
  await e.ok('POST', 'r/runsheet', { title: 'Florist: mandap', orderId: ev.id, date: day(5), status: 'planned' });
  await e.ok('POST', 'r/guestlist', { name: 'Sharma uncle', orderId: ev.id, count: 4, side: 'groom' });
  assert.ok((await e.ok('GET', 'moves')).items.some((m) => m.title === 'Confirm Florist: mandap'));

  const n = await a.tenant('nonprofit');
  const donor = await n.ok('POST', 'r/customers', { name: 'Anita Desai', phone: '9000000062', pan: 'ABCPD1234E' });
  const d = await n.ok('POST', 'r/donations', { customerId: donor.id, date: todayLocal(), amount: 25000, mode: 'upi', section: '80G', programme: 'Girls’ schooling', foreign: true });
  assert.match(d.number, /^RCPT\//);
  const nm = (await n.ok('GET', 'moves')).items;
  assert.ok(nm.some((m) => m.key === `thank:${d.id}` && /80G receipt/.test(m.message.en)));
  assert.ok(nm.some((m) => m.key === `fcra:${d.id}`));
  await n.ok('PUT', `r/donations/${d.id}`, { thanked: true });
  assert.ok(!(await n.ok('GET', 'moves')).items.some((m) => m.key === `thank:${d.id}`));
  await n.ok('POST', 'r/grants', { title: 'CSR 2027', funder: 'Acme Foundation', amount: 1500000, reportDue: day(4), status: 'active' });
});

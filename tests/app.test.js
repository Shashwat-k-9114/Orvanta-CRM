import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { database, files, statements } from '../server/db.js';
import { handleApi } from '../server/app.js';
import { INDUSTRY_LIST } from '../shared/industries.js';
import { buildSchema } from '../shared/schema.js';
import { DEFAULT_PRICING, quotePrice } from '../shared/pricing.js';

async function app() {
  const pg = new PGlite();
  for (const s of statements()) await pg.query(s);
  const db = database(async (sql, params) => (await pg.query(sql, params)).rows);
  const env = { db, files: files(db), SETUP_TOKEN: 'test-setup-token' };
  let n = 0;
  const client = () => {
    let cookie = '';
    const ip = `10.0.0.${++n}`;
    const call = async (method, path, body, headers = {}) => {
      const form = body instanceof FormData;
      const res = await handleApi(new Request(`https://x.test/api/${path}`, {
        method, headers: { cookie, 'x-client-ip': ip, ...(body && !form && { 'content-type': 'application/json' }), ...headers },
        body: body && (form ? body : JSON.stringify(body)),
      }), env);
      cookie = res.headers.get('set-cookie')?.split(';')[0] || cookie;
      const isJson = res.headers.get('content-type')?.includes('json');
      return { status: res.status, body: isJson ? await res.json() : await res.text() };
    };
    call.ok = async (...args) => {
      const r = await call(...args);
      assert.ok(r.status < 300, `${args[0]} ${args[1]} → ${r.status} ${JSON.stringify(r.body)}`);
      return r.body;
    };
    return call;
  };
  const platform = client();
  await platform.ok('POST', 'auth/setup', { setupToken: 'test-setup-token', company: 'Us', name: 'Founder', email: 'f@us.test', password: 'correct-horse-battery' });
  const tenant = async (industry, email) => {
    const c = client();
    await c.ok('POST', 'auth/signup', { company: `${industry} co`, industry, name: 'Owner', email, password: 'correct-horse-battery', acceptTerms: true });
    return c;
  };
  return { env, client, platform, tenant };
}

test('every industry builds a coherent schema and serves its dashboard', async () => {
  const a = await app();
  let i = 0;
  for (const pack of INDUSTRY_LIST) {
    const schema = buildSchema(pack.slug);
    for (const [type, def] of Object.entries(schema)) {
      const names = def.fields.map((f) => f.name);
      assert.equal(new Set(names).size, names.length, `${pack.slug}.${type} has duplicate fields`);
      for (const f of def.fields) if (f.type === 'ref') assert.ok(schema[f.to], `${pack.slug}.${type}.${f.name} → missing ${f.to}`);
      for (const k of def.list) assert.ok(names.includes(k) || k === 'total', `${pack.slug}.${type} lists unknown ${k}`);
    }
    // signup is rate limited per address; each client has its own
    const c = await a.tenant(pack.slug, `o${++i}@t.test`);
    await c.ok('GET', 'dashboard');
    for (const type of Object.keys(schema)) await c.ok('GET', `r/${type}`);
  }
});

test('one organisation can never reach another’s data', async () => {
  const a = await app();
  const one = await a.tenant('retail', 'a@a.test');
  const two = await a.tenant('retail', 'b@b.test');
  const customer = await one.ok('POST', 'r/customers', { name: 'Private Person', phone: '9000000001' });
  const form = new FormData();
  form.set('file', new File(['secret'], 's.pdf', { type: 'application/pdf' }));
  const doc = await one.ok('POST', 'files', form);
  assert.equal(await one.ok('GET', `files/${doc.id}`), 'secret');

  assert.equal((await two('GET', `r/customers/${customer.id}`)).status, 404);
  assert.equal((await two('PUT', `r/customers/${customer.id}`, { name: 'x' })).status, 404);
  assert.equal((await two('DELETE', `r/customers/${customer.id}`)).status, 404);
  assert.equal((await two('GET', `files/${doc.id}`)).status, 404);
  assert.equal((await two('POST', 'r/orders', { title: 'x', customerId: customer.id })).status, 400);
  assert.equal((await two.ok('GET', 'r/customers')).items.length, 0);
  assert.equal((await two.ok('GET', 'search?q=private')).items.length, 0);
  assert.equal((await two('GET', 'platform/overview')).status, 404);
  assert.equal((await two.ok('GET', 'users')).items.length, 1);
});

test('clashes, stock, documents and client links', async () => {
  const a = await app();
  const clinic = await a.tenant('clinic', 'c@c.test');
  const patient = await clinic.ok('POST', 'r/customers', { name: 'Asha' });
  const slot = { customerId: patient.id, doctor: 'Dr Rao', date: '2027-01-05', start: '10:00', end: '10:30' };
  await clinic.ok('POST', 'r/appointments', slot);
  assert.equal((await clinic('POST', 'r/appointments', { ...slot, doctor: 'dr rao', start: '10:15', end: '10:45' })).status, 409);
  await clinic.ok('POST', 'r/appointments', { ...slot, start: '10:30', end: '11:00' });
  await clinic.ok('POST', 'r/visits', { customerId: patient.id, date: '2027-01-05', followUp: new Date().toISOString().slice(0, 10) });
  assert.equal((await clinic.ok('GET', 'dashboard')).upcoming[0].name, 'Visit note: Asha');

  const hotel = await a.tenant('hotel', 'h@h.test');
  const guest = await hotel.ok('POST', 'r/customers', { name: 'Guest' });
  const stay = { customerId: guest.id, room: '101', checkIn: '2027-01-05', checkOut: '2027-01-08' };
  await hotel.ok('POST', 'r/stays', stay);
  assert.equal((await hotel('POST', 'r/stays', { ...stay, checkIn: '2027-01-07', checkOut: '2027-01-09' })).status, 409);
  await hotel.ok('POST', 'r/stays', { ...stay, checkIn: '2027-01-08', checkOut: '2027-01-09' });

  const shop = await a.tenant('retail', 's@s.test');
  const item = await shop.ok('POST', 'r/products', { name: 'Rice', stock: 5, reorderLevel: 3 });
  const move = { note: 'sale', productId: item.id, date: '2027-01-05', direction: 'out', qty: 4 };
  const saved = await shop.ok('POST', 'r/stockmoves', move);
  assert.equal((await shop.ok('GET', `r/products/${item.id}`)).stock, 1);
  assert.equal((await shop('POST', 'r/stockmoves', move)).status, 409);
  assert.equal((await shop.ok('GET', 'dashboard')).lowStock.length, 1);
  await shop.ok('DELETE', `r/stockmoves/${saved.id}`);
  assert.equal((await shop.ok('GET', `r/products/${item.id}`)).stock, 5);

  const buyer = await shop.ok('POST', 'r/customers', { name: 'Buyer' });
  const quote = await shop.ok('POST', 'r/quotations', { title: 'Bulk', customerId: buyer.id, items: [{ desc: 'Rice', qty: 2, cost: 50, price: 80 }] });
  const { token } = await shop.ok('POST', `r/quotations/${quote.id}/share`, {});
  const shared = await a.client().ok('GET', `public/share/${token}`);
  assert.ok(!/cost|margin|markup/i.test(JSON.stringify(shared)));
  await a.client().ok('POST', `public/share/${token}/accept`, { name: 'Buyer' });
  const order = await shop.ok('POST', `r/quotations/${quote.id}/convert`, {});
  await shop.ok('POST', `r/orders/${order.id}/convert`, {});
  await shop.ok('POST', `r/quotations/${quote.id}/share`, { revoke: true });
  assert.equal((await a.client()('GET', `public/share/${token}`)).status, 404);
});

test('plans limit seats and features; the platform activates and suspends', async () => {
  const a = await app();
  const t = await a.tenant('general', 't@t.test');
  const overview = await a.platform.ok('GET', 'platform/overview');
  const [row] = overview.tenants;
  assert.equal(row.state, 'trial');
  assert.equal((await a.platform.ok('GET', 'r/leads')).items.length, 1, 'signup lands in our own pipeline');

  // During the trial: Growth features, a few seats.
  await t.ok('GET', 'audit');
  const staff = (n) => ({ name: 'S', email: `s${n}@t.test`, role: 'sales', password: 'correct-horse-battery' });
  await t.ok('POST', 'users', staff(1));

  // Trial over and nothing paid: read-only, but the data can still be read and exported, and the plan chosen.
  await a.platform.ok('PUT', `platform/tenants/${row.id}`, { trialEnds: '2000-01-01' });
  const me = await t.ok('GET', 'me');
  assert.equal(me.entitlement.state, 'expired');
  assert.equal(me.entitlement.readOnly, true);
  assert.equal((await t('POST', 'r/tasks', { title: 'x' })).status, 402);
  assert.equal((await t('POST', 'users', staff(2))).status, 402);
  await t.ok('GET', 'r/leads');
  await t.ok('GET', 'export');
  // Website enquiries still arrive so nothing is lost.
  await a.client().ok('POST', `public/lead/${me.org.publicKey}`, { name: 'Late enquiry', phone: '9000000001' }, { origin: 'https://elsewhere.test' });

  await t.ok('POST', 'org/plan', { plan: 'growth', seats: 5, extraStorageGb: 3, cycle: 'annual' });
  assert.equal((await a.platform.ok('GET', 'platform/overview')).tenants[0].requested.plan, 'growth');
  const activated = await a.platform.ok('PUT', `platform/tenants/${row.id}`, { plan: 'growth', seats: 5, extraStorageGb: 3, paidUntil: '2099-01-01' });
  assert.ok(activated.invoice, 'activation raises our invoice');
  const ours = (await a.platform.ok('GET', 'r/invoices')).items.find((i) => i.number === activated.invoice);
  assert.equal(ours.status, 'paid');
  assert.equal(ours.totals.subtotal, 899 * 5 * 12 + 3 * 20 * 12);
  assert.equal(ours.totals.gst, 0, 'no GST before we are registered');
  const paid = await t.ok('GET', 'me');
  assert.equal(paid.entitlement.state, 'active');
  assert.equal(paid.entitlement.storageMb, (5 * 5 + 3) * 1024);
  await t.ok('POST', 'users', staff(2));
  await t.ok('GET', 'audit');
  assert.ok((await a.platform.ok('GET', 'platform/overview')).metrics.mrrInr > 0);

  await a.platform.ok('PUT', `platform/tenants/${row.id}`, { suspended: true });
  assert.equal((await t('GET', 'me')).status, 403);
});

test('public lead forms, cross-site writes and pricing arithmetic', async () => {
  const a = await app();
  const t = await a.tenant('salon', 'x@x.test');
  const { org } = await t.ok('GET', 'me');
  await a.client().ok('POST', `public/lead/${org.publicKey}`, { name: 'Walk In', phone: '9000000000' }, { origin: 'https://elsewhere.test' });
  assert.equal((await t.ok('GET', 'r/leads')).items.length, 1);
  assert.equal((await t('POST', 'r/tasks', { title: 'x' }, { origin: 'https://evil.test' })).status, 403);

  const q = quotePrice(DEFAULT_PRICING, { plan: 'growth', seats: 10, cycle: 'annual' });
  assert.equal(q.subtotal, 899 * 10 * 12 * 0.92);
  assert.equal(q.total, q.subtotal, 'no GST until registered');
  const same = quotePrice(DEFAULT_PRICING, { plan: 'growth', seats: 10, gst: { registered: true, sellerState: '06', buyerState: '06' } });
  assert.equal(same.tax, Math.round(q.subtotal * 18) / 100);
  assert.equal(same.cgst + same.sgst, same.tax);
  assert.equal(same.igst, 0);
  const other = quotePrice(DEFAULT_PRICING, { plan: 'growth', seats: 10, gst: { registered: true, sellerState: '06', buyerState: '27' } });
  assert.equal(other.igst, other.tax);
  assert.equal(other.cgst, 0);
  assert.equal(quotePrice(DEFAULT_PRICING, { plan: 'growth', seats: 10, currency: 'usd', gst: { registered: true } }).tax, 0, 'exports are zero-rated');
  assert.equal(quotePrice(DEFAULT_PRICING, { plan: 'starter', seats: 2, extraStorageGb: 10, cycle: 'monthly' }).storage, 10 * 20 * 1.25);
  assert.ok(quotePrice(DEFAULT_PRICING, { cycle: 'monthly' }).perUserMonth > quotePrice(DEFAULT_PRICING, { cycle: 'annual' }).perUserMonth);
  assert.equal(quotePrice(DEFAULT_PRICING, { plan: 'starter', seats: 50 }).users, 10);
  assert.equal(DEFAULT_PRICING.plans.free, undefined, 'there is no free plan');

  // the public price list hides coupons and the calculator must still work with it
  const published = await a.client().ok('GET', 'public/pricing');
  assert.equal(published.coupons, undefined);
  assert.equal(quotePrice(published, { plan: 'growth', seats: 5 }).users, 5);
});

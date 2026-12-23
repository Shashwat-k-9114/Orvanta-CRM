import { connectorRoutes, whatsappOn, connectorsOf } from './connectors.js';
import { icalFeed } from './ical.js';
import { BRAND } from '../shared/brand.js';
import { can, validate, MANAGERS } from '../shared/schema.js';
import { entitlement, PAID_PLANS, READ_ONLY_MESSAGE } from '../shared/pricing.js';
import { todayLocal } from '../shared/money.js';
import { addDays, chargesTax, COUNTRIES, regionOf, region, currencySymbol } from '../shared/region.js';
import { useRegion, withRegion } from './region.js';
import { json, fail, HttpError, readJson, rateLimit, randomToken, uid, now, verifyPassword } from './util.js';
import { store, audit, loadPricing } from './store.js';
import { session, authRoutes, userRoutes, platformOrg, ip } from './auth.js';
import { platformRoutes } from './platform.js';
import { movesRoutes } from './moves.js';
import { actionRoutes, importRecords, exportAll } from './actions.js';
import { quotePrice } from '../shared/pricing.js';
import { stockOn } from '../shared/specialist.js';
import { gstRoutes } from './gst.js';
import { CLOSED_STAGES } from '../shared/industries.js';
import { forgotPassword, resetPassword, razorpayWebhook, dailyJob, paymentLink, razorpayOn, emailOn } from './integrations.js';
import { subscriptionInvoice } from './platform.js';
import { buildMoves } from './moves.js';
import { cleanId, idProblem, gstState, GST_STATES } from '../shared/taxids.js';

const MAX_FILE = 4 * 1024 * 1024;
const FILE_TYPES = {
  'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'application/msword': 'doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

/* ---------------- public ---------------- */

/** Lead capture: a tenant's own form (by public key) or our marketing site's contact form. */
async function publicLead(request, env, key) {
  const db = env.db;
  const body = await readJson(request, 12000);
  const org = key ? await db.one('SELECT * FROM orgs WHERE public_key = ? AND suspended = 0', key) : await platformOrg(db);
  if (!org) fail(404, 'This form is not available');
  useRegion(org);
  if (request.method === 'GET') return json({ name: org.name });
  if (body.website) return json({ ok: true }); // honeypot
  await rateLimit(db, `lead:${org.id}:${ip(request)}`, 8, 3600);
  const text = (k, n = 500) => String(body[k] ?? '').trim().slice(0, n);
  const api = store(db, org);
  const input = {
    name: text('name', 120), email: text('email', 200), phone: text('phone', 30), company: text('company', 200),
    interest: text('interest', 200), message: text('message', 4000), source: 'website', priority: 'warm', nextFollowUp: todayLocal(),
  };
  if (!input.email && !input.phone) fail(400, 'Share a phone number or email so we can reply');
  const { data, error } = validate(api.schema.leads, input);
  if (error) fail(400, error);
  await api.create('leads', data, null);
  return json({ ok: true }, 201);
}

/** Client-facing copy: never includes cost, markup or margin. */
function sanitize(r) {
  const keys = ['number', 'title', 'docType', 'status', 'date', 'dueDate', 'validUntil', 'terms', 'notes', 'gstRate', 'supplyType', 'acceptedAt', 'acceptedBy'];
  const out = Object.fromEntries(keys.filter((k) => r[k] !== undefined && r[k] !== '').map((k) => [k, r[k]]));
  const markup = Number(r.markupPct) || 0;
  out.items = (r.items || []).map((i) => ({
    desc: i.desc, qty: Number(i.qty) || 0,
    price: i.price !== undefined && i.price !== '' && i.price !== null ? Number(i.price) : Math.round(Number(i.cost || 0) * (1 + markup / 100) * 100) / 100,
  }));
  const { cost, margin, marginPct, ...totals } = r.totals || {};
  out.totals = totals;
  return out;
}

async function publicShare(request, env, token, action) {
  const db = env.db;
  if (!/^[a-f0-9]{48}$/.test(token)) fail(404, 'This link is not valid');
  const row = await db.one('SELECT * FROM records WHERE share_token = ? AND deleted_at IS NULL', token);
  const org = row && await db.one('SELECT * FROM orgs WHERE id = ? AND suspended = 0', row.org_id);
  if (!org || !['quotations', 'invoices'].includes(row.type)) fail(404, 'This link is not valid');
  useRegion(org);
  const api = store(db, org);
  const record = await api.get(row.type, row.id);
  if (action === 'accept') {
    if (request.method !== 'POST' || row.type !== 'quotations') fail(405, 'Not allowed');
    await rateLimit(db, `accept:${ip(request)}`, 10, 3600);
    const name = String((await readJson(request, 2000)).name || '').trim().slice(0, 120);
    if (!name) fail(400, 'Type your name to accept');
    if (!['draft', 'sent'].includes(record.status)) fail(409, 'This can no longer be accepted');
    if (record.validUntil && record.validUntil < todayLocal()) fail(409, 'This has expired. Ask for a fresh one.');
    await api.update(row.type, row.id, { status: 'accepted', acceptedAt: now(), acceptedBy: name }, null, 'client-accept');
    await api.create('tasks', { title: `${record.number} accepted by ${name}`, due: todayLocal(), status: 'open', priority: 'high', customerId: record.customerId }, null);
    return json({ ok: true });
  }
  const customer = record.customerId ? await api.get('customers', record.customerId) : null;
  const settings = JSON.parse(org.settings);
  const branded = entitlement(org, await loadPricing(db)).features.includes('branding');
  return json({
    type: row.type,
    doc: sanitize(record),
    client: customer && { name: customer.name, company: customer.company, address: customer.address, gstin: customer.gstin },
    seller: { name: org.name, ...settings.company, ...(branded && settings.brand) },
    region: { country: region().country, timezone: region().timezone },
  }, 200, { 'x-robots-tag': 'noindex' });
}

/* ---------------- records ---------------- */

const unregistered = (org) => !chargesTax(JSON.parse(org.settings).company, regionOf(org.settings));
const noTax = (def, org, data) => (def.shareable && unregistered(org) ? { ...data, gstRate: 0, tcsRate: 0 } : data);

const clean = (def, input) => {
  const { data, error } = validate(def, input);
  if (error) fail(400, error);
  return data;
};

/** lead → customer, quotation → order, order → invoice */
async function convert(api, user, type, id) {
  const source = await api.get(type, id);
  if (!source) fail(404, 'Not found');
  const allowed = (t) => { if (!can(api.schema, user.role, t, 'write')) fail(403, 'Not allowed'); };

  if (type === 'leads') {
    allowed('customers');
    if (source.customerId) {
      const existing = await api.get('customers', source.customerId);
      if (existing) return existing;
    }
    const digits = (v) => String(v || '').replace(/\D/g, '').slice(-10);
    const match = (await api.list('customers')).find((c) => (source.email && c.email?.toLowerCase() === source.email.toLowerCase()) || (digits(source.phone).length === 10 && digits(c.phone) === digits(source.phone)));
    const customer = match || await api.create('customers', clean(api.schema.customers, { name: source.name, phone: source.phone, email: source.email, company: source.company }), user);
    await api.update('leads', id, { customerId: customer.id }, user);
    return customer;
  }

  if (type === 'quotations') {
    allowed('orders');
    const existing = (await api.list('orders')).find((o) => o.quotationId === id && o.status !== 'cancelled');
    if (existing) return existing;
    const order = await api.create('orders', clean(api.schema.orders, { title: source.title, customerId: source.customerId, quotationId: id, amount: source.total }), user);
    await api.update('quotations', id, { status: 'accepted' }, user);
    return order;
  }

  if (type === 'orders') {
    allowed('invoices');
    const q = source.quotationId ? await api.get('quotations', source.quotationId) : null;
    const items = q ? sanitize(q).items : [{ desc: source.title, qty: 1, price: Number(source.amount) || 0 }];
    return api.create('invoices', clean(api.schema.invoices, {
      customerId: source.customerId, orderId: id, date: todayLocal(), items,
      discount: q?.discount || 0, gstRate: q && !unregistered(api.org) ? q.gstRate || 0 : 0, supplyType: q?.supplyType || 'intra',
    }), user);
  }
  return fail(400, 'Cannot convert this');
}

async function uniqueBarcode(api, data, selfId) {
  if (!data.barcode) return;
  if ((await api.list('products')).some((p) => p.id !== selfId && p.barcode === data.barcode)) fail(409, 'Another item already has this barcode');
}

async function recordRoutes(request, env, { user, org }, type, id, action) {
  const api = store(env.db, org);
  const def = api.schema[type];
  if (!def || !Object.hasOwn(api.schema, type)) fail(404, 'Unknown resource');
  const method = request.method;
  if (!can(api.schema, user.role, type, method === 'GET' ? 'read' : 'write')) fail(403, 'Your role does not allow this');

  if (!id) {
    if (method === 'GET') return json({ items: await api.list(type) });
    if (method === 'POST') {
      if (def.upload) fail(400, 'Upload documents through /api/files');
      const data = noTax(def, org, clean(def, await readJson(request)));
      if (type === 'products') await uniqueBarcode(api, data);
      return json(await api.create(type, data, user), 201);
    }
    fail(405, 'Method not allowed');
  }
  const record = await api.get(type, id);
  if (!record) fail(404, 'Not found');

  if (action === 'share') {
    if (!def.shareable || method !== 'POST') fail(405, 'Not allowed');
    const { revoke } = await readJson(request, 500);
    const token = revoke ? null : record.shareToken || randomToken(24);
    await api.setShare(id, token);
    await audit(env.db, org.id, user, revoke ? 'unshare' : 'share', type, id, record.number);
    return json({ token: token || '' });
  }
  if (action === 'convert') {
    if (method !== 'POST') fail(405, 'Method not allowed');
    return json(await convert(api, user, type, id), 201);
  }
  if (method === 'GET') return json(record);
  if (method === 'PUT') {
    const { data, error } = validate(def, await readJson(request), { partial: true });
    if (error) fail(400, error);
    // Issued tax invoices are immutable apart from status, notes and transport details (e-way bill); cancel and reissue instead.
    if (type === 'invoices' && record.docType === 'tax-invoice') {
      const locked = Object.keys(data).filter((k) => !['status', 'notes', 'dueDate', 'ewayBill', 'vehicle', 'transporter', 'distanceKm'].includes(k) && JSON.stringify(data[k]) !== JSON.stringify(record[k] ?? ''));
      if (locked.length) fail(409, 'A tax invoice cannot be edited. Cancel it and raise a new one.');
    }
    if (type === 'products') await uniqueBarcode(api, data, id);
    if (type === 'purchaseorders' && (record.status === 'received' || data.status === 'received')) fail(409, 'Use “Receive” on the Inventory screen');
    return json(await api.update(type, id, def.shareable && unregistered(org) ? noTax(def, org, data) : data, user));
  }
  if (method === 'DELETE') {
    if (def.noDelete) fail(409, 'This cannot be deleted. Mark it cancelled instead.');
    if (!MANAGERS.includes(user.role) && !['activities', 'tasks'].includes(type)) fail(403, 'Only a manager can delete this');
    if (def.upload && record.fileKey) await env.files.delete(org.id, record.fileKey);
    await api.remove(type, id, user);
    return json({ ok: true });
  }
  return fail(405, 'Method not allowed');
}

async function fileRoutes(request, env, { user, org }, id) {
  const api = store(env.db, org);
  if (request.method === 'POST' && !id) {
    if (!can(api.schema, user.role, 'documents', 'write')) fail(403, 'Not allowed');
    if (Number(request.headers.get('content-length') || 0) > MAX_FILE + 100000) fail(413, 'File is larger than 4 MB');
    const form = await request.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') fail(400, 'Choose a file');
    if (file.size > MAX_FILE) fail(413, 'File is larger than 4 MB');
    if (!FILE_TYPES[file.type]) fail(415, 'Upload a PDF, image, Word or Excel file');
    const { storageMb, readOnly } = entitlement(org, await loadPricing(env.db));
    if (readOnly) fail(402, READ_ONLY_MESSAGE);
    if (await env.files.used(org.id) + file.size > storageMb * 1048576) fail(402, 'Your storage is full. Add storage under Plan & billing.');
    const meta = JSON.parse(form.get('meta') || '{}');
    const data = clean(api.schema.documents, { ...meta, name: meta.name || file.name });
    const fileKey = `${uid()}.${FILE_TYPES[file.type]}`;
    await env.files.put(org.id, fileKey, file.type, await file.arrayBuffer());
    return json(await api.create('documents', { ...data, fileKey, fileName: file.name.slice(0, 200), mime: file.type, size: file.size }, user), 201);
  }
  if (request.method === 'GET' && id) {
    if (!can(api.schema, user.role, 'documents', 'read')) fail(403, 'Not allowed');
    const doc = await api.get('documents', id);
    const bytes = doc?.fileKey && await env.files.get(org.id, doc.fileKey);
    if (!bytes) fail(404, 'File not found');
    await audit(env.db, org.id, user, 'download', 'documents', id, doc.name);
    return new Response(bytes, {
      headers: {
        'content-type': doc.mime, 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
        'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff',
      },
    });
  }
  return fail(405, 'Method not allowed');
}

/* ---------------- dashboard & search ---------------- */

/** A readable name even for modules whose first field is a link, such as appointments. */
function titleOf(def, r, customers = []) {
  const title = def.fields.find((f) => f.name === def.title);
  if (title?.type !== 'ref' && r[def.title]) return r[def.title];
  const person = customers.find((c) => c.id === r.customerId)?.name;
  return person ? `${def.one}: ${person}` : r.number || def.one;
}

async function dashboard(db, { user, org }) {
  const api = store(db, org);
  const { schema } = api;
  const types = Object.keys(schema).filter((t) => can(schema, user.role, t, 'read') && !['activities', 'templates'].includes(t));
  const data = Object.fromEntries(await Promise.all(types.map(async (t) => [t, await api.list(t)])));
  const of = (t) => data[t] || [];
  const today = todayLocal();
  const plus = (days) => addDays(today, days);
  const sum = (list, fn) => list.reduce((a, x) => a + (Number(fn(x)) || 0), 0);
  const signed = (p) => (p.direction === 'refund' ? -1 : 1) * (Number(p.amount) || 0);

  const paid = {};
  for (const p of of('payments')) paid[p.orderId] = (paid[p.orderId] || 0) + signed(p);
  const live = of('orders').filter((o) => o.status !== 'cancelled');
  const closed = CLOSED_STAGES;
  const open = of('leads').filter((l) => !closed.includes(l.stage));
  const seesMoney = can(schema, user.role, 'payments', 'read');
  const dues = seesMoney ? live.map((o) => ({ id: o.id, title: o.title, number: o.number, due: o.dueDate || '', balance: (Number(o.amount) || 0) - (paid[o.id] || 0) })).filter((o) => o.balance > 0.5) : [];

  // Anything with a date that needs attention: follow-ups on industry modules, expiries, renewals.
  const upcoming = [];
  const clock = [];
  for (const type of types) {
    const def = schema[type];
    const dateField = def.alert || (type === 'documents' || type === 'products' ? 'expiry' : null);
    for (const r of of(type)) {
      if (dateField && r[dateField] && r[dateField] <= plus(30) && r[dateField] >= plus(-60) && !['done', 'cancelled', 'filed', 'shipped', 'paid'].includes(r.status) && !(type === 'batches' && !(r.qty > 0))) {
        upcoming.push({ type, id: r.id, name: titleOf(def, r, of('customers')), what: def.fields.find((f) => f.name === dateField).label, date: r[dateField] });
      }
      if (def.clash) {
        const on = r[def.clash.date];
        if (on === today && r.status !== 'cancelled') clock.push({ type, id: r.id, name: titleOf(def, r, of('customers')), who: r[def.clash.by], time: def.clash.start ? r[def.clash.start] : '' });
      }
    }
  }

  const month = today.slice(0, 7);
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(`${month}-15T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - (5 - i));
    return d.toISOString().slice(0, 7);
  });

  return {
    counts: {
      newLeads: of('leads').filter((l) => l.stage === schema.leads.fields.find((f) => f.name === 'stage').options[0]).length,
      openLeads: open.length,
      openOrders: live.filter((o) => !['completed', 'delivered', 'dispatched'].includes(o.status)).length,
      openTickets: of('tickets').filter((t) => t.status !== 'resolved').length,
    },
    money: seesMoney ? {
      collectedThisMonth: sum(of('payments').filter((p) => p.date?.startsWith(month)), signed),
      receivable: sum(dues, (d) => d.balance) + sum(of('sales').filter((s) => s.status === 'due'), (s) => s.total) + sum(of('fees').filter((f) => f.status === 'due' && f.due <= today), (f) => f.amount),
      payable: sum(of('expenses'), (e) => Math.max(0, (e.amount || 0) - (e.paidAmount || 0))),
      pipeline: sum(open, (l) => l.value),
      byMonth: months.map((m) => ({ month: m, booked: sum(live.filter((o) => o.createdAt.startsWith(m)), (o) => o.amount), collected: sum(of('payments').filter((p) => p.date?.startsWith(m)), signed) })),
    } : null,
    followUps: open.filter((l) => l.nextFollowUp && l.nextFollowUp <= today).slice(0, 20),
    tasks: of('tasks').filter((t) => t.status === 'open' && (!t.due || t.due <= plus(2))).slice(0, 20),
    today: clock.sort((a, b) => a.time.localeCompare(b.time)).slice(0, 30),
    upcoming: upcoming.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 25),
    dues: dues.slice(0, 20),
    lowStock: of('products').filter((p) => p.reorderLevel > 0 && (Number(p.stock) || 0) <= p.reorderLevel).slice(0, 20),
    sources: Object.entries(of('leads').reduce((a, l) => ({ ...a, [l.source || 'other']: (a[l.source || 'other'] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]),
  };
}

async function search(db, { user, org }, q) {
  const term = q.trim().toLowerCase();
  if (term.length < 2) return [];
  const { schema } = store(db, org);
  const rows = await db.all('SELECT id, type, data FROM records WHERE org_id = ? AND deleted_at IS NULL AND strpos(lower(data), ?) > 0 ORDER BY updated_at DESC LIMIT 200', org.id, term);
  const customers = rows.length ? await store(db, org).list('customers') : [];
  return rows.filter((row) => schema[row.type] && row.type !== 'activities' && can(schema, user.role, row.type, 'read')).slice(0, 30).map((row) => {
    const r = JSON.parse(row.data);
    return { type: row.type, id: row.id, title: titleOf(schema[row.type], r, customers), sub: [r.number, r.phone].filter(Boolean).join(' · ') };
  });
}

/* ---------------- organisation & subscription ---------------- */

/** Where subscribers send money: our own UPI ID, until a payment gateway is connected. */
async function payTo(db) {
  const us = await platformOrg(db);
  const company = us ? JSON.parse(us.settings).company || {} : {};
  return { upiId: company.upiId || BRAND.upiId, name: company.legalName || us?.name || BRAND.name, bankDetails: company.bankDetails || '', gstin: company.gstin || '', state: gstState(company.gstin) || company.state || '' };
}

/** GST on a subscription: charged once we are registered; place of supply is the customer's state. */
export function subscriptionGst(seller, buyerCompany = {}) {
  return { registered: !!seller.gstin, sellerState: seller.state, buyerState: gstState(buyerCompany.gstin) || buyerCompany.state || '' };
}

async function orgInfo(db, { user, org }, env) {
  const pricing = await loadPricing(db);
  const settings = JSON.parse(org.settings);
  const e = entitlement(org, pricing);
  return {
    user,
    payTo: { ...(await payTo(db)), razorpay: !!env && razorpayOn(env) },
    email: !!env && emailOn(env),
    storageUsedMb: env?.files ? Math.round((await env.files.used(org.id)) / 104857.6) / 10 : null,
    org: { id: org.id, name: org.name, industry: org.industry, publicKey: org.public_key, isPlatform: !!org.is_platform, company: settings.company || {}, region: { country: region().country, timezone: region().timezone }, regionLocked: await hasMoney(db, org.id), currency: org.currency, deleteOn: settings.deleteOn || null, brand: e.features.includes('branding') ? settings.brand || {} : {}, planRequest: settings.planRequest || null, trialEnds: org.trial_ends, paidUntil: org.paid_until, modules: { stock: stockOn(org.industry, settings) }, connected: { whatsapp: whatsappOn(org), indiamart: !!connectorsOf(org).indiamart?.key } },
    entitlement: e,
    pricing: { ...pricing, coupons: undefined },
  };
}

/** Once money is recorded, changing currency would rewrite history, so the country is fixed. */
async function hasMoney(db, orgId) {
  return !!(await db.one("SELECT 1 AS x FROM records WHERE org_id = ? AND deleted_at IS NULL AND type IN ('invoices', 'sales', 'payments', 'creditnotes', 'expenses') LIMIT 1", orgId));
}

async function orgRoutes(request, env, current, action) {
  const { user, org } = current;
  if (request.method !== 'PUT' && request.method !== 'POST') fail(405, 'Method not allowed');
  if (user.role !== 'owner') fail(403, 'Only the owner can change this');
  const db = env.db;
  const body = await readJson(request, 8000);
  const settings = JSON.parse(org.settings);
  const text = (v, n = 300) => String(v || '').trim().slice(0, n);

  // Leaving: the workspace is erased 30 days after the owner asks, and they can change their mind until then.
  if (action === 'delete') {
    if (org.is_platform) fail(400, 'The platform account cannot be deleted here');
    if (body.cancel) delete settings.deleteOn;
    else {
      const row = await db.one('SELECT pass FROM users WHERE id = ?', user.id);
      await rateLimit(db, `delete:${user.id}`, 6, 900);
      if (!(await verifyPassword(String(body.password || ''), row.pass))) fail(400, 'Password is wrong');
      settings.deleteOn = addDays(todayLocal(), 30);
    }
    await db.run('UPDATE orgs SET settings = ? WHERE id = ?', JSON.stringify(settings), org.id);
    await audit(db, org.id, user, 'update', 'organisation', org.id, body.cancel ? 'Deletion cancelled' : `Deletion requested for ${settings.deleteOn}`);
    return json({ deleteOn: settings.deleteOn || null });
  }

  if (action === 'plan') {
    const pricing = await loadPricing(db);
    if (!PAID_PLANS.includes(body.plan) || !pricing.plans[body.plan]) fail(400, 'Choose a plan');
    settings.planRequest = { plan: body.plan, seats: Math.min(1000, Math.max(1, Math.floor(Number(body.seats)) || 1)), extraStorageGb: Math.min(10000, Math.max(0, Math.floor(Number(body.extraStorageGb)) || 0)), cycle: body.cycle === 'monthly' ? 'monthly' : 'annual', coupon: text(body.coupon, 30), utr: text(body.utr, 40), at: now() };
    const max = pricing.plans[body.plan].maxUsers;
    if (settings.planRequest.seats > max) fail(400, `${pricing.plans[body.plan].name} allows up to ${max} users. Choose a bigger plan.`);
    const currency = region().india ? 'inr' : 'usd';
    const quote = quotePrice(pricing, { ...settings.planRequest, currency, gst: subscriptionGst(await payTo(db), settings.company) });
    Object.assign(settings.planRequest, { amount: quote.total, currency, subtotal: quote.subtotal, gst: quote.tax });
    // Indian payment links are in rupees; other countries are invoiced in dollars and sent a payment link by us.
    if (currency === 'inr' && razorpayOn(env) && quote.total > 0) settings.planRequest.pay = await paymentLink(env, org, user, settings.planRequest);
    const us = await platformOrg(db);
    if (us) await store(db, us).create('tasks', { title: `Upgrade request: ${org.name} wants ${body.plan} × ${settings.planRequest.seats}${settings.planRequest.extraStorageGb ? ` + ${settings.planRequest.extraStorageGb} GB` : ''} (${settings.planRequest.cycle})`, due: todayLocal(), status: 'open', priority: 'high', notes: `Contact ${user.name} <${user.email}>. Amount ${currency === 'inr' ? '₹' : 'US$'}${settings.planRequest.amount}.${currency === 'usd' ? ` Customer in ${region().country}: send an international payment link.` : ''}${settings.planRequest.utr ? ` Says paid, UTR ${settings.planRequest.utr}. Check your bank before activating.` : ''}` }, null);
  } else {
    if (body.region) {
      const { country, timezone } = body.region;
      if (!COUNTRIES[country]) fail(400, 'Choose a country from the list');
      if (country !== region().country && await hasMoney(db, org.id)) fail(409, 'The country is fixed once bills, invoices or payments exist, because their currency would change. Contact us if it is wrong.');
      settings.region = { country, ...(timezone && { timezone: text(timezone, 60) }) };
      if (regionOf(settings).timezone !== timezone) delete settings.region.timezone;
      if (country !== region().country) {
        // Tax IDs and rates belong to a country.
        for (const k of ['gstin', 'pan', 'state', 'upiId', 'taxRate']) if (settings.company) delete settings.company[k];
        if (!org.paid_until) await db.run('UPDATE orgs SET currency = ? WHERE id = ?', country === 'IN' ? 'inr' : 'usd', org.id);
      }
      useRegion({ settings });
    }
    if (body.company) {
      const { india } = region();
      settings.company = Object.fromEntries(['legalName', 'gstin', 'pan', 'state', 'address', 'phone', 'email', 'upiId', 'bankDetails', 'taxRate', 'payLink'].map((k) => [k, text(body.company[k], 500)]));
      if (settings.company.payLink && !/^https:\/\/[^\s]+\.[^\s]+$/.test(settings.company.payLink)) fail(400, 'The payment link must start with https://');
      if (settings.company.taxRate !== '' && !(Number(settings.company.taxRate) >= 0 && Number(settings.company.taxRate) <= 60)) fail(400, 'The tax rate must be between 0 and 60');
      if (india && settings.company.state && !GST_STATES[settings.company.state]) fail(400, 'Choose a state from the list');
      if (india && gstState(settings.company.gstin)) settings.company.state = gstState(settings.company.gstin);
      if (india) for (const k of ['gstin', 'pan']) {
        settings.company[k] = cleanId(settings.company[k]);
        const problem = idProblem(k, settings.company[k]);
        if (problem) fail(400, problem);
      }
    }
    if (body.brand) {
      if (!entitlement(org, await loadPricing(db)).features.includes('branding')) fail(402, 'White labelling is part of the Business plan');
      const logo = text(body.brand.logo, 500);
      const color = text(body.brand.color, 7);
      if (logo && !/^https:\/\//.test(logo)) fail(400, 'The logo must be an https link');
      if (color && !/^#[0-9a-f]{6}$/i.test(color)) fail(400, 'Use a colour like #5b4bdb');
      settings.brand = { logo, color };
    }
    if (body.modules && typeof body.modules.stock === 'boolean') settings.modules = { ...settings.modules, stock: body.modules.stock };
    if (body.name !== undefined) await db.run('UPDATE orgs SET name = ? WHERE id = ?', text(body.name, 120) || org.name, org.id);
  }
  await db.run('UPDATE orgs SET settings = ? WHERE id = ?', JSON.stringify(settings), org.id);
  await audit(db, org.id, user, 'update', 'organisation', org.id, action || 'settings');
  return json({ ok: true });
}

/* ---------------- router ---------------- */

async function route(request, env) {
  const url = new URL(request.url);
  const [a, b, c, d] = url.pathname.replace(/^\/api\/?/, '').split('/').map(decodeURIComponent);
  const method = request.method;
  if (!env.db) fail(503, 'The database is not configured (set DATABASE_URL)');

  // Cross-site request forgery: browsers send Origin on writes. Public lead forms are open by design.
  if (method !== 'GET' && method !== 'HEAD' && !(a === 'public' && b === 'lead')) {
    const origin = request.headers.get('origin');
    if (origin && new URL(origin).host !== url.host) fail(403, 'Cross-origin request refused');
  }

  if (a === 'public') {
    if (b === 'pricing') return json({ ...(await loadPricing(env.db)), coupons: undefined });
    // Vercel adds the visitor's country; nothing is stored.
    if (b === 'where') { const seen = request.headers.get('x-vercel-ip-country'); return json({ country: COUNTRIES[seen] ? seen : null }); }
    if (b === 'lead') return publicLead(request, env, c || '');
    if (b === 'share') return publicShare(request, env, c || '', d);
    if (b === 'ical' && method === 'GET') return icalFeed(env, c || '', d || '');
  }
  if (a === 'auth' && b === 'forgot' && method === 'POST') return forgotPassword(request, env);
  if (a === 'auth' && b === 'reset' && method === 'POST') return resetPassword(request, env);
  if (a === 'hooks' && b === 'razorpay' && method === 'POST') return razorpayWebhook(request, env, { raiseInvoice: subscriptionInvoice, platformOrg });
  if (a === 'cron' && ['daily', 'hourly'].includes(b)) return dailyJob(request, env, buildMoves, { hourly: b === 'hourly' });
  if (a === 'auth') return authRoutes(request, env, b);

  const current = await session(request, env.db);
  if (!current) fail(401, 'Please sign in');
  useRegion(current.org);
  if (current.org.suspended) fail(403, 'This account is suspended. Contact support.');

  if (a === 'me') return json(await orgInfo(env.db, current, env));
  if (a === 'moves') return movesRoutes(request, env, current);
  if (a === 'x' && method === 'POST') return actionRoutes(request, env, current, b);
  if (a === 'import' && method === 'POST') return importRecords(request, env, current, b);
  if (a === 'export' && method === 'GET') return exportAll(env, current);
  if (a === 'gst') return gstRoutes(request, env, current, b);
  if (a === 'r') return recordRoutes(request, env, current, b, c, d);
  if (a === 'dashboard') return json(await dashboard(env.db, current));
  if (a === 'search') return json({ items: await search(env.db, current, url.searchParams.get('q') || '') });
  if (a === 'files') return fileRoutes(request, env, current, b);
  if (a === 'users') return userRoutes(request, env, current, b);
  if (a === 'org') return orgRoutes(request, env, current, b);
  if (a === 'connectors') return connectorRoutes(request, env, current, b, c);
  if (a === 'platform') return platformRoutes(request, env, current, b, c);
  if (a === 'audit' && method === 'GET') {
    if (!MANAGERS.includes(current.user.role)) fail(403, 'Not allowed');
    if (!entitlement(current.org, await loadPricing(env.db)).features.includes('audit')) fail(402, 'The activity log is part of the Growth plan');
    return json({ items: await env.db.all('SELECT * FROM audit WHERE org_id = ? ORDER BY id DESC LIMIT 300', current.org.id) });
  }
  return fail(404, 'Not found');
}

export async function handleApi(request, env) {
  try {
    return await withRegion(() => route(request, env));
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status);
    console.error(error);
    return json({ error: 'Something went wrong on our side' }, 500);
  }
}

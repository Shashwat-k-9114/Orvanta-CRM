// Specialist operations: billing, stock, table orders, folios, production and fees.
import { validate, can, MANAGERS, coerceRow } from '../shared/schema.js';
import { INDUSTRIES } from '../shared/industries.js';
import { APPS, FOLIOS, appsFor, stockOn } from '../shared/specialist.js';
import { entitlement, READ_ONLY_MESSAGE } from '../shared/pricing.js';
import { todayLocal, round2, roundMoney, discountAmount } from '../shared/money.js';
import { addDays, chargesTax, region, sampleText } from '../shared/region.js';
import { json, fail, readJson, uid, now } from './util.js';
import { store, loadPricing, audit } from './store.js';
import { OPS } from './ops.js';
import { NAMES as SAMPLE_NAMES, ITEMS as SAMPLE_ITEMS } from '../shared/sandbox.js';

const MODES = ['cash', 'upi', 'card', 'bank-transfer', 'mobile-money', 'credit'];
const num = (v, name, { min = 0, max = 1e9 } = {}) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) fail(400, `${name} is not valid`);
  return n;
};
const text = (v, n = 200) => String(v ?? '').trim().slice(0, n);
const list = (v) => (Array.isArray(v) && v.length && v.length <= 200 ? v : fail(400, 'Add at least one item'));
const tracked = (p) => p.stock !== undefined && p.stock !== '';

/** One stock-changing operation at a time per business, so two counters cannot sell the same last item. */
async function locked(db, orgId, fn) {
  const key = `ops:${orgId}`;
  for (let i = 0; ; i += 1) {
    const t = Date.now();
    const got = await db.one('INSERT INTO locks (key, expires) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET expires = excluded.expires WHERE locks.expires < ? RETURNING key', key, t + 15000, t);
    if (got) break;
    if (i > 40) fail(409, 'Another bill is being saved. Please try again.');
    await new Promise((r) => setTimeout(r, 100));
  }
  try { return await fn(); } finally { await db.run('DELETE FROM locks WHERE key = ?', key); }
}

/** Checks every line against stock before anything is written, then returns a function that deducts. */
async function planStock(api, user, lines) {
  const need = new Map();
  for (const l of lines) if (l.productId) need.set(l.productId, (need.get(l.productId) || 0) + l.qty);
  if (!need.size) return async () => [];
  const batches = api.schema.batches ? await api.list('batches') : [];
  const today = todayLocal();
  const plan = [];
  for (const [id, qty] of need) {
    const product = await api.get('products', id);
    if (!product) fail(400, 'An item no longer exists');
    const mine = batches.filter((b) => b.productId === id && b.qty > 0).sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'));
    if (!tracked(product)) continue; // services have no stock
    const expired = mine.filter((b) => b.expiry && b.expiry < today).reduce((s, b) => s + b.qty, 0);
    const available = round2(Number(product.stock) - expired);
    if (qty > available) fail(409, `Only ${Math.max(0, available)} of ${product.name} can be used${expired ? ` (${expired} expired)` : ''}`);
    plan.push({ product, qty, usable: mine.filter((b) => !b.expiry || b.expiry >= today) });
  }
  return async () => {
    const taken = [];
    for (const { product, qty, usable } of plan) {
      await api.update('products', product.id, { stock: round2(product.stock - qty) }, user, 'stock-out');
      const entry = { productId: product.id, qty, batches: [] };
      taken.push(entry);
      let left = qty;
      for (const batch of usable) {
        if (left <= 0) break;
        const take = Math.min(left, batch.qty);
        await api.update('batches', batch.id, { qty: round2(batch.qty - take) }, user, 'stock-out');
        entry.batches.push({ id: batch.id, qty: take });
        left -= take;
      }
    }
    return taken;
  };
}

async function cleanLines(api, input) {
  const out = [];
  for (const raw of list(input)) {
    const product = raw.productId ? await api.get('products', raw.productId) : null;
    if (raw.productId && !product) fail(400, 'An item no longer exists');
    const desc = text(raw.desc) || product?.name;
    if (!desc) fail(400, 'Every line needs a name');
    out.push({
      ...(product && { productId: product.id }), desc,
      qty: num(raw.qty ?? 1, `Quantity of ${desc}`, { min: 0.001, max: 1e6 }),
      price: num(raw.price ?? product?.price ?? 0, `Rate of ${desc}`),
      gstRate: product?.gstRate,
      ...(product?.hsn && { hsn: String(product.hsn).slice(0, 8) }),
    });
  }
  return out;
}

async function payment(api, user, sale, mode, extra = {}) {
  if (!sale.total) return;
  await api.create('payments', { amount: sale.total, date: todayLocal(), saleId: sale.id, direction: 'received', mode, reference: sale.number, ...extra }, user);
}

/** Creates a bill. Prices include tax; tax is shown only for GST-registered businesses. */
async function makeBill(api, user, { lines, mode = 'cash', discount = 0, discountType = 'amount', customerId, customerName, source }) {
  if (!MODES.includes(mode)) fail(400, 'Unknown payment mode');
  if (customerId) {
    const customer = await api.get('customers', customerId);
    if (!customer) fail(400, 'Customer no longer exists');
    customerName = customer.name;
  }
  if (mode === 'credit' && !customerId) fail(400, 'Choose a customer for a credit bill');
  const gross = roundMoney(lines.reduce((s, l) => s + l.qty * l.price, 0));
  if (!['amount', 'percent'].includes(discountType)) fail(400, 'A discount is an amount or a percentage');
  const off = discountAmount(gross, num(discount || 0, 'Discount', { max: discountType === 'percent' ? 100 : gross }), discountType);
  const registered = chargesTax(JSON.parse(api.org.settings).company);
  const fallback = region().india ? INDUSTRIES[api.org.industry].tax : region().taxRate;
  const taxAmount = registered
    ? roundMoney(lines.reduce((s, l) => { const rate = Number(l.gstRate === '' || l.gstRate === undefined ? fallback : l.gstRate); return s + (l.qty * l.price * rate) / (100 + rate); }, 0) * (gross ? (gross - off) / gross : 0))
    : 0;
  const sale = await api.create('sales', {
    date: todayLocal(), customerId: customerId || '', customerName: text(customerName) || 'Walk-in', total: roundMoney(gross - off), taxAmount, discount: off, ...(discountType === 'percent' && { discountPct: Number(discount) }), mode,
    status: mode === 'credit' ? 'due' : 'paid', source: source || 'counter',
    // The rate used is kept on each line so GST returns can be prepared from bills later.
    lines: lines.map(({ gstRate, ...l }) => ({ ...l, ...(registered && { gstRate: Number(gstRate === '' || gstRate === undefined ? fallback : gstRate) }) })),
  }, user);
  if (mode !== 'credit') await payment(api, user, sale, mode);
  await loyalty(api, user, sale, 1);
  return sale;
}

/** Retail loyalty: 1 point for every ₹100 billed to a known customer; taken back if the bill is cancelled. */
async function loyalty(api, user, sale, sign) {
  if (!sale.customerId || !api.schema.customers.fields.some((f) => f.name === 'loyaltyPoints')) return;
  const points = Math.floor((Number(sale.total) || 0) / 100);
  const c = points && await api.get('customers', sale.customerId);
  if (c) await api.update('customers', c.id, { loyaltyPoints: Math.max(0, (Number(c.loyaltyPoints) || 0) + sign * points) }, user, 'loyalty');
}

const days = (from, to) => Math.max(1, Math.round((new Date(to) - new Date(from)) / 86400000));

const HANDLERS = {
  sale: ['counter', async ({ api, user, body }) => {
    const lines = await cleanLines(api, body.items);
    const deduct = await planStock(api, user, lines);
    const sale = await makeBill(api, user, { ...body, lines, source: 'counter' });
    return api.update('sales', sale.id, { taken: await deduct() }, user);
  }],

  /** A doctor's consultation fee, taken at the desk from the patient queue. One bill per appointment. */
  'visit-fee': [null, async ({ api, user, body }) => {
    if (!api.schema.appointments?.fields.some((f) => f.name === 'fee')) fail(404, 'Not part of your edition');
    const visit = await api.get('appointments', body.id);
    if (!visit) fail(404, 'Appointment not found');
    if (visit.billId) fail(409, 'The fee for this appointment is already billed');
    if (visit.status === 'cancelled') fail(409, 'This appointment was cancelled');
    const fee = num(body.fee, 'The fee', { min: 0.01 });
    if (body.mode === 'credit') fail(400, 'Choose how it was paid');
    const sale = await makeBill(api, user, { lines: [{ desc: `Consultation${visit.doctor ? `, ${visit.doctor}` : ''}`, qty: 1, price: fee }], mode: body.mode, customerId: visit.customerId, source: 'appointments' });
    await api.update('appointments', visit.id, { fee, billId: sale.id }, user, 'bill');
    return sale;
  }],

  'sale-collect': [null, async ({ api, user, body }) => {
    const sale = await api.get('sales', body.id);
    if (!sale) fail(404, 'Bill not found');
    if (sale.status !== 'due') fail(409, 'This bill is already paid');
    if (!MODES.includes(body.mode) || body.mode === 'credit') fail(400, 'Choose how it was paid');
    const saved = await api.update('sales', sale.id, { status: 'paid', mode: body.mode }, user, 'collect');
    await payment(api, user, saved, body.mode);
    return saved;
  }],

  'sale-void': [null, async ({ api, user, body }) => {
    if (!MANAGERS.includes(user.role)) fail(403, 'Only a manager can cancel a bill');
    const sale = await api.get('sales', body.id);
    if (!sale) fail(404, 'Bill not found');
    if (sale.status === 'cancelled') fail(409, 'This bill is already cancelled');
    const reason = text(body.reason);
    if (!reason) fail(400, 'Say why the bill is being cancelled');
    for (const entry of sale.taken || []) {
      const product = await api.get('products', entry.productId);
      if (product) await api.update('products', product.id, { stock: round2((Number(product.stock) || 0) + entry.qty) }, user, 'stock-in');
      for (const used of entry.batches) {
        const batch = await api.get('batches', used.id);
        if (batch) await api.update('batches', batch.id, { qty: round2(batch.qty + used.qty) }, user, 'stock-in');
      }
    }
    // money already taken goes back out, so the day's totals stay true
    if (sale.status === 'paid') await payment(api, user, sale, sale.mode, { direction: 'refund' });
    for (const type of ['fees', 'appointments', FOLIOS[api.org.industry]?.type]) {
      if (!type || !api.schema[type]) continue;
      const source = (await api.list(type)).find((r) => r.billId === sale.id);
      if (source) await api.update(type, source.id, { billId: '', ...(type === 'fees' && { status: 'due' }) }, user);
    }
    await loyalty(api, user, sale, -1);
    return api.update('sales', sale.id, { status: 'cancelled', cancelReason: reason }, user, 'cancel');
  }],

  receive: ['stock', async ({ api, user, body }) => {
    const rows = [];
    for (const raw of list(body.items)) {
      const product = await api.get('products', raw.productId);
      if (!product) fail(400, 'Choose an item on every line');
      if (raw.expiry && !/^\d{4}-\d{2}-\d{2}$/.test(raw.expiry)) fail(400, 'Expiry must be a date');
      rows.push({ productId: product.id, desc: product.name, qty: num(raw.qty, `Quantity of ${product.name}`, { min: 0.001 }), cost: num(raw.cost || 0, 'Cost'), batchNo: text(raw.batchNo, 60), expiry: raw.expiry || '' });
    }
    if (body.vendorId && !(await api.get('vendors', body.vendorId))) fail(400, 'Supplier no longer exists');
    for (const row of rows) {
      const product = await api.get('products', row.productId);
      await api.update('products', product.id, { stock: round2((Number(product.stock) || 0) + row.qty), ...(row.cost && { cost: row.cost }) }, user, 'stock-in');
      if (api.schema.batches && (row.batchNo || row.expiry)) await api.create('batches', { batchNo: row.batchNo || '-', productId: row.productId, qty: row.qty, expiry: row.expiry }, user);
    }
    return api.create('purchases', { date: todayLocal(), vendorId: body.vendorId || '', total: round2(rows.reduce((s, r) => s + r.qty * r.cost, 0)), lines: rows }, user);
  }],

  'tab-add': ['kitchen', async ({ api, user, body }) => {
    const lines = (await cleanLines(api, body.items)).map((l) => ({ id: uid(), productId: l.productId, name: l.desc, qty: l.qty, price: l.price, state: 'new', note: '', at: now() }));
    lines.forEach((l, i) => { l.note = text(body.items[i].note, 120); });
    const table = text(body.table, 40);
    if (!table) fail(400, 'Choose a table');
    const open = (await api.list('tabs')).find((t) => t.table === table && t.status === 'open');
    return open ? api.update('tabs', open.id, { lines: [...open.lines, ...lines] }, user) : api.create('tabs', { table, status: 'open', lines }, user);
  }],

  'tab-line': ['kitchen', async ({ api, user, body }) => {
    const tab = await api.get('tabs', body.id);
    if (!tab || tab.status !== 'open') fail(404, 'Order not found');
    if (!['new', 'preparing', 'ready', 'served', 'cancelled'].includes(body.state)) fail(400, 'Unknown state');
    const line = tab.lines.find((l) => l.id === body.lineId);
    if (!line) fail(404, 'Item not found');
    if (body.state === 'cancelled' && line.state !== 'new' && !MANAGERS.includes(user.role)) fail(403, 'Only a manager can cancel food already started');
    const lines = tab.lines.map((l) => (l.id === line.id ? { ...l, state: body.state } : l));
    const empty = lines.every((l) => l.state === 'cancelled');
    return api.update('tabs', tab.id, { lines, ...(empty && { status: 'cancelled' }) }, user);
  }],

  'tab-bill': ['kitchen', async ({ api, user, body }) => {
    const tab = await api.get('tabs', body.id);
    if (!tab || tab.status !== 'open') fail(409, 'This table is already billed');
    const lines = await cleanLines(api, tab.lines.filter((l) => l.state !== 'cancelled').map((l) => ({ productId: l.productId, desc: l.name, qty: l.qty, price: l.price })));
    const deduct = await planStock(api, user, lines);
    const sale = await makeBill(api, user, { ...body, lines, source: `Table ${tab.table}` });
    const saved = await api.update('sales', sale.id, { taken: await deduct() }, user);
    await api.update('tabs', tab.id, { status: 'billed', saleId: sale.id }, user);
    return saved;
  }],

  bill: [null, async ({ api, user, body }) => {
    const folio = FOLIOS[api.org.industry];
    if (!folio) fail(404, 'Not available');
    const record = await api.get(folio.type, body.id);
    if (!record) fail(404, 'Not found');
    if (record.billId) fail(409, 'This is already billed');
    if (record.status === 'cancelled') fail(409, 'This was cancelled');
    const room = folio.room && record[folio.room[0]] ? await api.get(folio.room[1], record[folio.room[0]]) : null;
    const lines = [];
    if (folio.from) {
      // A seasonal rate for the room type applies when the booking has no rate of its own.
      const season = !Number(record.rate) && api.schema.seasons && (await api.list('seasons')).find((x) => x.from <= record[folio.from] && record[folio.from] <= x.to && (!x.roomKind || x.roomKind === room?.kind));
      const rate = Number(record.rate) || Number(season?.rate) || Number(room?.rate) || 0;
      const count = days(record[folio.from], todayLocal());
      if (rate) lines.push({ desc: `${folio.unit === 'night' ? 'Room' : 'Bed'} charges, ${count} ${folio.unit}${count > 1 ? 's' : ''}`, qty: count, price: rate });
    }
    for (const c of record.charges || []) if (c.desc) lines.push({ desc: text(c.desc), qty: num(c.qty || 1, 'Quantity'), price: num(c.price || 0, 'Rate') });
    if (!lines.length) {
      if (Number(record.amount)) lines.push({ desc: record.title, qty: 1, price: Number(record.amount) });
      else fail(400, 'Nothing to bill. Set a rate or add charges first.');
    }
    if (body.dryRun) return { lines, total: round2(lines.reduce((s, l) => s + l.qty * l.price, 0)) };
    const sale = await makeBill(api, user, { ...body, lines, customerId: record.customerId, source: folio.type });
    await api.update(folio.type, record.id, { ...folio.done, billId: sale.id, ...(folio.from === 'admitted' && { discharged: todayLocal() }) }, user, 'bill');
    if (room) {
      if (folio.room[1] === 'beds') await api.update('beds', room.id, { status: 'cleaning' }, user);
      else if (api.schema.housekeeping) await api.create('housekeeping', { room: room.name, status: 'dirty', date: todayLocal() }, user);
    }
    return sale;
  }],

  produce: ['production', async ({ api, user, body }) => {
    const order = await api.get('workorders', body.id);
    if (!order?.productId) fail(400, 'Set the finished item on the work order first');
    const qty = num(body.qty, 'Good quantity', { min: 0 });
    const rejected = num(body.rejected || 0, 'Rejected quantity');
    if (qty + rejected <= 0) fail(400, 'Enter a quantity');
    const bom = (await api.list('boms')).find((b) => b.productId === order.productId);
    if (!bom) fail(400, 'Create a bill of materials for this item first');
    const used = (bom.components || []).filter((c) => c.productId && c.qty > 0).map((c) => ({ productId: c.productId, qty: round2(Number(c.qty) * (qty + rejected)) }));
    const deduct = await planStock(api, user, used);
    const finished = await api.get('products', order.productId);
    if (!finished) fail(400, 'The finished item no longer exists');
    await deduct();
    await api.update('products', finished.id, { stock: round2((Number(finished.stock) || 0) + qty) }, user, 'produced');
    const produced = round2((Number(order.produced) || 0) + qty);
    return api.update('workorders', order.id, { produced, rejected: round2((Number(order.rejected) || 0) + rejected), status: produced >= order.quantity ? 'done' : 'running' }, user, 'produce');
  }],

  'fees-generate': ['fees', async ({ api, user, body }) => {
    const { data, error } = validate(api.schema.fees, { title: body.title, amount: body.amount, due: body.due, customerId: 'x' });
    if (error) fail(400, error);
    const group = text(body.batch, 60).toLowerCase();
    const people = (await api.list('customers')).filter((c) => !group || String(c.batch || '').toLowerCase() === group);
    const existing = await api.list('fees');
    const missing = people.filter((p) => !existing.some((f) => f.customerId === p.id && f.title === data.title && f.due === data.due));
    if (missing.length > 500) fail(400, 'Raise fees for up to 500 people at a time, using batches');
    for (const person of missing) await api.create('fees', { ...data, customerId: person.id, status: 'due' }, user);
    return { created: missing.length, skipped: people.length - missing.length };
  }],

  'fee-collect': ['fees', async ({ api, user, body }) => {
    const fee = await api.get('fees', body.id);
    if (!fee || fee.status === 'paid') fail(409, 'Already collected');
    if (body.mode === 'credit') fail(400, 'Choose how it was paid');
    const sale = await makeBill(api, user, { lines: [{ desc: fee.title, qty: 1, price: Number(fee.amount) }], mode: body.mode, customerId: fee.customerId, source: 'fees' });
    await api.update('fees', fee.id, { status: 'paid', billId: sale.id }, user, 'collect');
    return sale;
  }],
};

Object.assign(HANDLERS, OPS);

/* ---------- professional services ---------- */

const pad = (n) => String(n).padStart(2, '0');
/** Statutory due dates for a month, by service. Dates are the usual ones; check for government extensions. */
export function complianceFor(month, services) {
  const [y, m] = month.split('-').map(Number);
  const on = (d, mm = m, yy = y) => `${yy}-${pad(mm)}-${pad(d)}`;
  const prev = m === 1 ? 12 : m - 1;
  const has = (s) => services.some((x) => String(x).toUpperCase().includes(s));
  const out = [];
  if (has('GST')) out.push(['GSTR-1 for ' + `${pad(prev)}/${prev === 12 ? y - 1 : y}`, on(11), 'gst'], ['GSTR-3B for ' + `${pad(prev)}/${prev === 12 ? y - 1 : y}`, on(20), 'gst']);
  if (has('TDS')) {
    out.push(['TDS payment for last month', m === 4 ? on(30) : on(7), 'tds']);
    const q = { 7: 'Q1', 10: 'Q2', 1: 'Q3', 5: 'Q4' }[m];
    if (q) out.push([`TDS return ${q}`, m === 5 ? on(31) : on(31), 'tds']);
  }
  if (has('ITR') || has('TAX')) {
    if ([6, 9, 12, 3].includes(m)) out.push(['Advance tax instalment', on(15), 'itr']);
    if (m === 7) out.push(['ITR filing (non-audit)', on(31), 'itr']);
    if (m === 10) out.push(['ITR filing (audit cases)', on(31), 'itr']);
  }
  if (has('AUDIT') && m === 9) out.push(['Tax audit report', on(30), 'audit']);
  if (has('ROC')) {
    if (m === 10) out.push(['AOC-4 (financial statements)', on(30), 'roc']);
    if (m === 11) out.push(['MGT-7 (annual return)', on(29), 'roc']);
    if (m === 6) out.push(['DPT-3', on(30), 'roc']);
  }
  return out;
}

Object.assign(HANDLERS, {
  'compliance-generate': [null, async ({ api, user, body }) => {
    if (!api.schema.deadlines || !region().india) fail(404, 'Not part of your edition');
    const month = String(body.month || '').match(/^\d{4}-\d{2}$/) ? body.month : todayLocal().slice(0, 7);
    const have = new Set((await api.list('deadlines')).map((d) => `${d.customerId}|${d.title}|${d.due}`));
    let made = 0;
    for (const c of await api.list('customers')) {
      for (const [title, due, kind] of complianceFor(month, c.services || [])) {
        if (have.has(`${c.id}|${title}|${due}`)) continue;
        await api.create('deadlines', { title, customerId: c.id, due, status: 'open', kind, notes: 'Usual due date. Check for any extension notified by the government.' }, user);
        made += 1;
      }
    }
    return { made, month };
  }],
  'bill-time': [null, async ({ api, user, body }) => {
    if (!api.schema.timelog) fail(404, 'Not part of your edition');
    if (!can(api.schema, user.role, 'invoices', 'write')) fail(403, 'Only accounts or a manager can raise invoices');
    const order = await api.get('orders', body.orderId);
    if (!order) fail(404, 'Project not found');
    const rate = Number(order.hourlyRate) || 0;
    if (!rate) fail(400, 'Set an hourly rate on this engagement first');
    const entries = (await api.list('timelog')).filter((t) => t.orderId === order.id && t.billable && !t.billed);
    const extras = api.schema.changerequests ? (await api.list('changerequests')).filter((r) => r.orderId === order.id && r.status === 'approved') : [];
    if (!entries.length && !extras.length) fail(400, 'No unbilled billable hours or approved change requests');
    const items = entries.map((t) => ({ desc: `${t.work} (${t.date})`, hsn: '998311', qty: Number(t.hours) || 0, price: rate }));
    for (const r of extras) items.push({ desc: `Change request: ${r.title}`, hsn: '998311', qty: 1, price: Number(r.amount) || (Number(r.hours) || 0) * rate });
    const inv = await api.create('invoices', { docType: 'invoice', customerId: order.customerId, orderId: order.id, date: todayLocal(), dueDate: addDays(todayLocal(), 15), status: 'issued', items, gstRate: chargesTax(JSON.parse(api.org.settings).company) ? region().taxRate : 0, supplyType: 'intra', discountType: 'amount', discount: 0, notes: `Time billed for ${order.title}` }, user);
    for (const t of entries) await api.update('timelog', t.id, { billed: true }, user, 'billed');
    for (const r of extras) await api.update('changerequests', r.id, { status: 'billed' }, user, 'billed');
    return inv;
  }],
});

/* ---------- sample records for a first look ---------- */

const SAMPLE_TYPES = ['customers', 'leads', 'products', 'quotations', 'tasks'];
Object.assign(HANDLERS, {
  'sample-data': [null, async ({ api, user, body }) => {
    if (!MANAGERS.includes(user.role)) fail(403, 'Only the owner or a manager can add or remove sample records');
    const existing = [];
    for (const t of SAMPLE_TYPES) if (api.schema[t]) existing.push(...(await api.list(t)).filter((r) => r.sample).map((r) => [t, r.id]));
    if (body.remove) {
      for (const [t, id] of existing) await api.remove(t, id, user);
      return { removed: existing.length };
    }
    if (existing.length) fail(409, 'Sample records are already in your workspace');
    const names = SAMPLE_NAMES.slice(0, 6);
    const items = (SAMPLE_ITEMS[api.org.industry] || SAMPLE_ITEMS.general).map(([n, ...rest]) => [sampleText(n), ...rest]);
    const stages = api.schema.leads.fields.find((f) => f.name === 'stage').options;
    const day = (n) => addDays(todayLocal(), n);
    const { india, dial } = region();
    const phone = (i) => (india ? `98100 0000${i}` : `+${dial} 555 010 00${i}`);
    const price = (v) => (india ? v : Number(sampleText(`₹${v}`).replace(/[^\d]/g, '')) || v);
    const made = [];
    const customers = [];
    for (let i = 0; i < 3; i += 1) {
      const c = await api.create('customers', { name: names[i], phone: phone(i), city: india ? ['Delhi', 'Pune', 'Jaipur'][i] : '', notes: 'Sample record', sample: true }, user);
      customers.push(c); made.push(c);
    }
    for (let i = 0; i < 3; i += 1) {
      made.push(await api.create('leads', {
        name: names[3 + i], phone: phone(3 + i), stage: stages[Math.min(i, stages.length - 1)], priority: ['hot', 'warm', 'cold'][i], source: ['whatsapp', 'website', 'referral'][i],
        interest: items[i % items.length][0], value: price(items[i % items.length][1]), nextFollowUp: day(i), assignee: user.id, message: 'Sample record', sample: true,
      }, user));
    }
    if (api.schema.products) {
      for (const [i, [name, amount]] of items.slice(0, 3).entries()) made.push(await api.create('products', { name, price: price(amount), ...(i === 0 && { stock: 20, reorderLevel: 5 }), notes: 'Sample record', sample: true }, user));
    }
    made.push(await api.create('quotations', {
      title: `${items[0][0]} for ${customers[0].name}`, customerId: customers[0].id, status: 'draft', validUntil: day(14),
      items: [{ desc: items[0][0], qty: 1, price: price(items[0][1]) }, { desc: items[1][0], qty: 2, price: price(items[1][1]) }], discountType: 'amount', discount: 0, gstRate: chargesTax(JSON.parse(api.org.settings).company) ? region().taxRate : 0, supplyType: 'intra', terms: 'Sample record', sample: true,
    }, user));
    made.push(await api.create('tasks', { title: `Call ${customers[1].name} about the quotation`, due: day(1), status: 'open', assignee: user.id, priority: 'high', customerId: customers[1].id, notes: 'Sample record', sample: true }, user));
    return { added: made.length };
  }],
});

export async function actionRoutes(request, env, { user, org }, name) {
  if (!Object.hasOwn(HANDLERS, name)) fail(404, 'Unknown action');
  const [app, run] = HANDLERS[name];
  if (app && !(appsFor(INDUSTRIES[org.industry], stockOn(org.industry, org.settings)).includes(app) && APPS[app].roles.includes(user.role))) fail(403, 'Your role or edition does not allow this');
  const body = await readJson(request, 60000);
  const api = store(env.db, org);
  const counter = async (key) => (await env.db.one('INSERT INTO counters (org_id, name, value) VALUES (?, ?, 1) ON CONFLICT(org_id, name) DO UPDATE SET value = counters.value + 1 RETURNING value', org.id, key)).value;
  return json(await locked(env.db, org.id, () => run({ api, user, body, counter })), 201);
}

/** Bring an existing list across from a spreadsheet. */
export async function importRecords(request, env, { user, org }, type) {
  const api = store(env.db, org);
  if (!['customers', 'products', 'leads', 'vendors'].includes(type) || !api.schema[type]) fail(404, 'This cannot be imported');
  if (!MANAGERS.includes(user.role) || !can(api.schema, user.role, type, 'write')) fail(403, 'Only a manager can import');
  const { rows } = await readJson(request, 400000);
  if (!Array.isArray(rows) || !rows.length || rows.length > 500) fail(400, 'Import between 1 and 500 rows at a time');
  const good = [];
  const errors = [];
  rows.forEach((row, i) => {
    const { data, error } = validate(api.schema[type], coerceRow(api.schema[type], row, { monthFirst: region().code === 'US', locale: region().locale }));
    if (error) errors.push(`Row ${i + 2}: ${error}`); else good.push(data);
  });
  const { records, readOnly } = entitlement(org, await loadPricing(env.db));
  if (readOnly) fail(402, READ_ONLY_MESSAGE);
  const { n } = await env.db.one('SELECT COUNT(*) AS n FROM records WHERE org_id = ? AND deleted_at IS NULL', org.id);
  if (Number(n) + good.length > records) fail(402, 'This import would exceed your plan’s record limit');
  for (const data of good) await api.create(type, data, user);
  return json({ imported: good.length, errors: errors.slice(0, 20) });
}

/** Everything a business has entered, for their own safekeeping. Never gated by plan. */
export async function exportAll(env, { user, org }) {
  if (user.role !== 'owner') fail(403, 'Only the owner can download a backup');
  const rows = await env.db.all('SELECT id, type, data, created_at FROM records WHERE org_id = ? AND deleted_at IS NULL ORDER BY created_at', org.id);
  await audit(env.db, org.id, user, 'export', 'backup', null, `${rows.length} records`);
  const data = {};
  for (const r of rows) (data[r.type] ||= []).push({ id: r.id, createdAt: r.created_at, ...JSON.parse(r.data) });
  return json({ business: org.name, exportedAt: now(), data }, 200, { 'content-disposition': 'attachment; filename="backup.json"' });
}

// Inventory, field sales and school operations. Registered into the same locked action runner.
import { MANAGERS } from '../shared/schema.js';
import { todayLocal, round2 } from '../shared/money.js';
import { fail } from './util.js';

const text = (v, n = 200) => String(v ?? '').trim().slice(0, n);
const num = (v, name, max = 1e9) => {
  const n = Number(v);
  if (v === '' || v === null || !Number.isFinite(n) || n < 0 || n > max) fail(400, `${name} is not valid`);
  return n;
};
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v);

/** EAN-13 in the range reserved for in-store codes (starts with 2). */
export function ean13(serial) {
  const body = `20${String(serial).padStart(10, '0')}`;
  const sum = [...body].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
  return body + ((10 - (sum % 10)) % 10);
}

export const OPS = {
  'po-receive': ['inventory', async ({ api, user, body }) => {
    const po = await api.get('purchaseorders', body.id);
    if (!po) fail(404, 'Purchase order not found');
    if (['received', 'cancelled'].includes(po.status)) fail(409, `This order is ${po.status}`);
    const lines = [];
    for (const row of po.items || []) {
      if (!row.productId) continue;
      const product = await api.get('products', row.productId);
      if (!product) fail(400, 'An item on this order no longer exists');
      const qty = num(row.qty, `Quantity of ${product.name}`);
      if (qty) lines.push({ product, productId: product.id, desc: product.name, qty, cost: num(row.cost || 0, 'Cost') });
    }
    if (!lines.length) fail(400, 'Add items to the order first');
    for (const l of lines) {
      const fresh = await api.get('products', l.productId);
      await api.update('products', l.productId, { stock: round2((Number(fresh.stock) || 0) + l.qty), ...(l.cost && { cost: l.cost }) }, user, 'stock-in');
    }
    const total = round2(lines.reduce((s, l) => s + l.qty * l.cost, 0));
    await api.create('purchases', { date: todayLocal(), vendorId: po.vendorId, total, lines: lines.map(({ product, ...l }) => l) }, user);
    // What we owe the supplier.
    if (total) await api.create('expenses', { description: `Supplies against ${po.number}`, amount: total, paidAmount: body.paid ? total : 0, date: todayLocal(), vendorId: po.vendorId, category: 'purchases' }, user);
    return api.update('purchaseorders', po.id, { status: 'received', total }, user, 'receive');
  }],

  reorder: ['inventory', async ({ api, user }) => {
    const onOrder = new Set((await api.list('purchaseorders')).filter((p) => ['draft', 'ordered'].includes(p.status)).flatMap((p) => (p.items || []).map((i) => i.productId)));
    const low = (await api.list('products')).filter((p) => p.reorderLevel > 0 && (Number(p.stock) || 0) <= p.reorderLevel && !onOrder.has(p.id));
    const byVendor = new Map();
    for (const p of low) if (p.vendorId) byVendor.set(p.vendorId, [...(byVendor.get(p.vendorId) || []), p]);
    for (const [vendorId, items] of byVendor) {
      if (!(await api.get('vendors', vendorId))) continue;
      // order up to twice the reorder level
      await api.create('purchaseorders', { vendorId, date: todayLocal(), status: 'draft', items: items.map((p) => ({ productId: p.id, qty: round2(p.reorderLevel * 2 - (Number(p.stock) || 0)), cost: p.cost || 0 })) }, user);
    }
    return { orders: byVendor.size, withoutSupplier: low.filter((p) => !p.vendorId).map((p) => p.name) };
  }],

  'stock-count': ['inventory', async ({ api, user, body }) => {
    const product = await api.get('products', body.productId);
    if (!product) fail(404, 'Item not found');
    const counted = num(body.counted, 'Counted quantity');
    const reason = text(body.note);
    if (!reason) fail(400, 'Give a reason for the correction');
    const record = await api.create('adjustments', { note: reason, productId: product.id, before: Number(product.stock) || 0, counted, date: todayLocal() }, user);
    await api.update('products', product.id, { stock: counted }, user, 'stock-count');
    return record;
  }],

  barcodes: ['inventory', async ({ api, user, counter }) => {
    const missing = (await api.list('products')).filter((p) => !p.barcode).slice(0, 500);
    for (const p of missing) await api.update('products', p.id, { barcode: ean13(await counter('barcode')) }, user);
    return { assigned: missing.length };
  }],

  checkin: ['field', async ({ api, user, body }) => {
    const customer = await api.get('customers', body.customerId);
    if (!customer) fail(404, 'Choose who you visited');
    const coord = (v, max) => (v === undefined || v === null || v === '' ? '' : Math.abs(Number(v)) <= max ? String(Math.round(Number(v) * 1e6) / 1e6) : fail(400, 'Location is not valid'));
    const orderValue = num(body.orderValue || 0, 'Order value');
    if (body.nextVisit && !isDate(body.nextVisit)) fail(400, 'Next visit must be a date');
    const outcome = text(body.outcome, 80);
    if (!outcome) fail(400, 'Say what happened');
    const record = await api.create('checkins', {
      person: user.name, userId: user.id, customerId: customer.id, date: todayLocal(),
      time: new Date(Date.now() + 19800000).toISOString().slice(11, 16),
      outcome, orderValue, lat: coord(body.lat, 90), lng: coord(body.lng, 180), accuracy: body.accuracy ? Math.round(num(body.accuracy, 'Accuracy', 1e7)) : '', note: text(body.note, 2000),
    }, user);
    await api.update('customers', customer.id, { nextVisit: body.nextVisit || '' }, user);
    if (orderValue) await api.create('orders', { title: `Field order: ${customer.name}`, customerId: customer.id, status: api.schema.orders.fields.find((f) => f.name === 'status').options[0], amount: orderValue, startDate: todayLocal(), assignee: user.id }, user);
    return record;
  }],

  attendance: ['attendance', async ({ api, user, body }) => {
    if (!isDate(body.date) || body.date > todayLocal()) fail(400, 'Choose today or an earlier date');
    const marks = Object.entries(body.marks || {});
    if (!marks.length || marks.length > 300) fail(400, 'Mark between 1 and 300 students');
    const students = new Set((await api.list('customers')).map((c) => c.id));
    const existing = (await api.list('attendance')).filter((a) => a.date === body.date);
    for (const [customerId, status] of marks) {
      if (!students.has(customerId) || !['present', 'absent', 'late', 'leave'].includes(status)) fail(400, 'Attendance entry is not valid');
    }
    for (const [customerId, status] of marks) {
      const old = existing.find((a) => a.customerId === customerId);
      if (!old) await api.create('attendance', { customerId, date: body.date, status }, user);
      else if (old.status !== status) await api.update('attendance', old.id, { status }, user);
    }
    return { saved: marks.length };
  }],

  marks: ['exams', async ({ api, user, body }) => {
    const exam = await api.get('exams', body.examId);
    if (!exam) fail(404, 'Choose an exam');
    const subject = text(body.subject, 80);
    if (!subject) fail(400, 'Choose a subject');
    const scores = Object.entries(body.scores || {}).filter(([, v]) => v !== '' && v !== null);
    if (!scores.length || scores.length > 300) fail(400, 'Enter at least one score');
    const students = new Set((await api.list('customers')).map((c) => c.id));
    const max = Number(exam.maxMarks) || 100;
    const clean = scores.map(([customerId, v]) => (students.has(customerId) ? [customerId, num(v, `Score (out of ${max})`, max)] : fail(400, 'Student no longer exists')));
    const existing = (await api.list('marks')).filter((m) => m.examId === exam.id && m.subject === subject);
    for (const [customerId, score] of clean) {
      const old = existing.find((m) => m.customerId === customerId);
      if (old) await api.update('marks', old.id, { score }, user);
      else await api.create('marks', { subject, examId: exam.id, customerId, score }, user);
    }
    return { saved: clean.length, by: MANAGERS.includes(user.role) ? 'manager' : 'staff' };
  }],
};

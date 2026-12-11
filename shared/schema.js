// The data model. A shared core plus an industry pack produces each organisation's schema.
import { INDUSTRIES } from './industries.js';
import { STOCK_DEFAULT, STOCK_KEYS, STOCK_MODULES } from './specialist.js';
import { cleanId, idProblem, GST_STATES } from './taxids.js';

/** Place of supply choices, e.g. "27-Maharashtra". */
export const STATE_OPTIONS = Object.entries(GST_STATES).map(([code, name]) => `${code}-${name}`);

export const ROLES = ['owner', 'manager', 'sales', 'operations', 'accounts'];
export const MANAGERS = ['owner', 'manager'];
const ALL = ROLES;
const GROUPS = {
  all: ALL,
  front: ['owner', 'manager', 'sales', 'operations'],
  sales: ['owner', 'manager', 'sales'],
  ops: ['owner', 'manager', 'operations'],
  acc: ['owner', 'manager', 'accounts'],
  money: ['owner', 'manager', 'accounts', 'sales'],
};

const human = (s) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()).replace(/ Id$/, '');
const TYPES = { t: 'text', ta: 'textarea', p: 'phone', e: 'email', n: 'number', m: 'money', d: 'date', tm: 'time', b: 'boolean', u: 'user', l: 'lines', gst: 'gstin', pan: 'pan' };

/**
 * Compact field notation: "name:type[*][=default] Label".
 * type is t, ta, p, e, n, m, d, tm, b, u, l, gst (GSTIN), pan, "a|b|c" for a choice, or ">resource" for a link.
 */
export function field(spec) {
  const [head, ...rest] = spec.split(' ');
  const [, name, rawType = 't', required, def] = head.match(/^(\w+)(?::([^*=]+))?(\*)?(?:=(.+))?$/);
  const label = rest.join(' ') || human(name.replace(/Id$/, ''));
  const out = { name, label, type: TYPES[rawType] || 'text' };
  if (rawType.startsWith('>')) Object.assign(out, { type: 'ref', to: rawType.slice(1) });
  else if (rawType.includes('|')) Object.assign(out, { type: 'select', options: rawType.split('|') });
  if (required) out.required = true;
  if (def !== undefined) out.default = out.type === 'number' ? Number(def) : def;
  return out;
}

const col = (key, label, type = 'text', extra = {}) => ({ key, label, type, ...extra });
const lineItems = () => ({
  name: 'items', label: 'Line items', type: 'items',
  columns: [col('desc', 'Description'), col('hsn', 'HSN/SAC'), col('qty', 'Qty', 'number'), col('cost', 'Unit cost', 'number', { internal: true }), col('price', 'Unit price', 'number')],
});
const taxFields = (rate) => [
  { name: 'markupPct', label: 'Markup % (when unit price is blank)', type: 'number', internal: true },
  field('discountType:amount|percent=amount Discount in'), field('discount:n Discount (₹ or %)'), field(`gstRate:n=${rate} GST %`),
  field('supplyType:intra|inter=intra Supply (intra = CGST+SGST, inter = IGST)'),
];

function core(pack) {
  const t = pack.terms;
  const res = (label, one, icon, read, write, fields, extra = {}) => ({
    label, one, icon, read: GROUPS[read], write: GROUPS[write], fields, title: fields[0].name, group: 'Sales',
    list: fields.filter((f) => f.type !== 'items').slice(0, 4).map((f) => f.name), ...extra,
  });
  return {
    leads: res(t.leads[0], t.leads[1], 'inbox', 'front', 'front', [
      field('name:t*'), field('phone:p'), field('email:e'),
      { ...field('stage:a|b'), options: pack.stages, default: pack.stages[0] },
      field('priority:hot|warm|cold=warm'),
      field('source:website|phone|whatsapp|walk-in|referral|social|ads|marketplace|other=phone'),
      field(`interest ${t.interest}`), field('value:m Expected value'), field('nextFollowUp:d Next follow-up'),
      field('assignee:u Assigned to'), field('customerId:>customers ' + t.customers[1]), field('company'), field('message:ta Requirement'),
    ], { list: ['name', 'interest', 'stage', 'nextFollowUp', 'assignee'], board: 'stage' }),
    customers: res(t.customers[0], t.customers[1], 'users', 'all', 'all', [
      field('name:t*'), field('phone:p'), field('email:e'), field('city'), field('company'), field('address:ta'),
      field('gstin:gst GSTIN'), { name: 'state', label: 'State (place of supply)', type: 'select', options: STATE_OPTIONS }, field('dob:d Date of birth'), field('tags:l'), field('marketingConsent:b Marketing consent'), field('notes:ta'),
    ], { list: ['name', 'phone', 'city', 'email'] }),
    activities: res('Activity', 'Activity', 'clock', 'all', 'all', [
      field('summary:ta* What happened'), field('kind:note|call|whatsapp|email|sms|meeting=note Type'),
      field('leadId:>leads'), field('customerId:>customers'), field('orderId:>orders'),
    ], { hidden: true }),
    tasks: res('Tasks', 'Task', 'check', 'all', 'all', [
      field('title:t* Task'), field('due:d'), field('status:open|done=open'), field('assignee:u Assigned to'),
      field('priority:high|normal|low=normal'), field('leadId:>leads'), field('customerId:>customers'), field('orderId:>orders'), field('notes:ta'),
    ]),
    quotations: res(t.quotes[0], t.quotes[1], 'quote', 'all', 'sales', [
      field('number'), field('title:t*'), field('customerId:>customers* ' + t.customers[1]),
      field('status:draft|sent|accepted|rejected|expired=draft'), field('leadId:>leads'), field('validUntil:d Valid until'),
      lineItems(), ...taxFields(pack.tax),
      field(`terms:ta Terms`),
    ], { number: 'QT', shareable: true, list: ['number', 'title', 'customerId', 'status', 'total'] }),
    orders: res(t.orders[0], t.orders[1], 'case', 'all', 'front', [
      field('number'), field('title:t*'), field('customerId:>customers* ' + t.customers[1]),
      { ...field('status:a|b'), options: pack.orderStages, default: pack.orderStages[0] },
      field('quotationId:>quotations ' + t.quotes[1]), field('startDate:d Start date'), field('dueDate:d Due / delivery date'),
      field('amount:m Value (incl. tax)'), field('assignee:u Owner'),
      { name: 'checklist', label: 'Checklist', type: 'items', columns: [col('item', 'Step'), col('done', 'Done', 'checkbox')] },
      field('notes:ta'),
    ], { number: 'OR', list: ['number', 'title', 'customerId', 'status', 'amount'], board: 'status', group: 'Operations' }),
    products: res(t.products[0], t.products[1], 'file', 'all', 'ops', [
      field('name:t*'), field('sku SKU / code'), field('barcode'), field('vendorId:>vendors Usual supplier'), field('category'), field('price:m Selling price'), field('cost:m Cost price'),
      field('stock:n In stock'), field('reorderLevel:n Reorder level'), field('unit'), field('expiry:d Expiry'), field('hsn HSN / SAC code'), field('gstRate:n GST %'), field('notes:ta'),
    ], { list: ['name', 'sku', 'price', 'stock'], group: 'Operations' }),
    vendors: res('Suppliers', 'Supplier', 'truck', 'all', 'ops', [
      field('name:t*'), field('category'), field('phone:p'), field('email:e'), field('city'), field('gstin:gst GSTIN'), field('terms:ta Rates & terms'),
    ], { group: 'Operations' }),
    tickets: res(t.tickets[0], t.tickets[1], 'chat', 'all', 'all', [
      field('subject:t*'), field('customerId:>customers ' + t.customers[1]), field('status:open|waiting|resolved=open'),
      field('priority:high|normal|low=normal'), field('assignee:u Assigned to'), field('due:d Resolve by'), field('details:ta'),
    ], { board: 'status', group: 'Operations' }),
    invoices: res('Invoices', 'Invoice', 'receipt', 'money', 'acc', [
      field('number'), field('docType:proforma|invoice|tax-invoice=proforma Document'), field('customerId:>customers* ' + t.customers[1]),
      field('date:d* Invoice date'), field('orderId:>orders ' + t.orders[1]), field('dueDate:d Due date'), field('status:issued|paid|cancelled=issued'),
      lineItems(), ...taxFields(pack.tax), field('notes:ta'),
    ], { number: 'IN', shareable: true, noDelete: true, list: ['number', 'customerId', 'date', 'status', 'total'], title: 'number', group: 'Finance' }),
    payments: res('Payments', 'Payment', 'rupee', 'money', 'acc', [
      field('reference UTR / reference'), field('amount:m*'), field('date:d*'), field('orderId:>orders ' + t.orders[1]), field('saleId:>sales Bill'),
      field('direction:received|refund=received'), field('mode:upi|bank-transfer|cash|card|cheque|payment-link=upi'),
    ], { list: ['date', 'orderId', 'direction', 'mode', 'amount'], group: 'Finance' }),
    sales: res('Bills', 'Bill', 'receipt', 'all', 'all', [
      field('number'), field('date:d'), field('customerName Customer'), field('customerId:>customers ' + t.customers[1]),
      field('total:m'), field('taxAmount:m Tax included'), field('discount:m'), field('mode'), field('status:paid|due=paid'), field('source'),
      { name: 'lines', label: 'Items', type: 'items', columns: [col('desc', 'Item'), col('qty', 'Qty', 'number'), col('price', 'Rate', 'number')] },
    ], { number: 'BL', list: ['number', 'date', 'customerName', 'status', 'total'], title: 'number', group: 'Finance', managed: true }),
    expenses: res('Expenses', 'Expense', 'wallet', 'acc', 'acc', [
      field('description:t*'), field('amount:m*'), field('paidAmount:m Paid so far'), field('date:d'), field('dueDate:d Due date'),
      field('category'), field('vendorId:>vendors Supplier'), field('orderId:>orders ' + t.orders[1]),
    ], { list: ['description', 'vendorId', 'dueDate', 'amount'], group: 'Finance' }),
    templates: res('Message templates', 'Template', 'chat', 'all', 'sales', [
      field('name:t*'), field('channel:whatsapp|email|sms=whatsapp'), field('subject Email subject'),
      { ...field('body:ta* Message'), help: 'Placeholders: {name} {interest} {link} {amount} {me}' },
    ], { group: 'Setup' }),
    documents: res('Documents', 'Document', 'file', 'all', 'all', [
      field('name:t*'), field('category:id-proof|contract|report|invoice|photo|certificate|other=other'),
      field('customerId:>customers ' + t.customers[1]), field('orderId:>orders ' + t.orders[1]), field('expiry:d Expiry date'),
      { ...field('fileName File'), readOnly: true }, field('notes:ta'),
    ], { upload: true, list: ['name', 'category', 'customerId', 'expiry'], group: 'Operations' }),
  };
}

const toField = (spec) => (typeof spec === 'string' ? field(spec) : spec);
const cache = new Map();

/** The full set of resources for one industry. */
export function buildSchema(industry, { stock } = {}) {
  const pack = INDUSTRIES[industry] || INDUSTRIES.general;
  const withStock = typeof stock === 'boolean' ? stock : STOCK_DEFAULT.has(pack.slug);
  const key = `${pack.slug}:${withStock ? 1 : 0}`;
  if (cache.has(key)) return cache.get(key);
  const out = core(pack);
  if (pack.noProducts) delete out.products;
  const have = new Set(pack.modules.map((m) => m.key));
  const modules = withStock
    ? [...pack.modules, ...(pack.noProducts ? [] : STOCK_MODULES.filter((m) => !have.has(m.key)))]
    : pack.modules.filter((m) => !STOCK_KEYS.has(m.key));
  for (const m of modules) {
    const fields = m.fields.map(toField);
    out[m.key] = {
      label: m.label, one: m.one, icon: m.icon || 'calendar', read: GROUPS.all, write: GROUPS[m.write || 'front'], fields,
      title: fields[0].name, list: fields.filter((f) => f.type !== 'items').slice(0, 5).map((f) => f.name), group: m.group || 'Industry',
      board: m.board, clash: m.clash, alert: m.alert, managed: m.managed, number: m.number, doc: m.doc,
      ...(m.list && { list: m.list }),
    };
  }
  for (const [key, extra] of Object.entries(pack.extend)) out[key]?.fields.push(...extra.map(toField));
  for (const [key, doc] of Object.entries(pack.docs || {})) if (out[key]) out[key].doc = doc;
  for (const def of Object.values(out)) {
    // Managed records are only ever written by the billing, stock and kitchen actions.
    if (def.managed) Object.assign(def, { write: [], noDelete: true });
    const number = def.fields.find((f) => f.name === 'number');
    if (number) number.readOnly = true;
  }
  cache.set(key, out);
  return out;
}

export const can = (schema, role, resource, action) => !!schema[resource]?.[action]?.includes(role);

/** Returns { data, error }. Unknown keys are dropped. With partial=true only supplied keys are checked. */
export function validate(def, input, { partial = false } = {}) {
  const data = {};
  if (!input || typeof input !== 'object') return { error: 'Invalid body' };
  for (const f of def.fields) {
    if (f.readOnly) continue;
    let v = input[f.name];
    if (v === undefined) {
      if (partial) continue;
      v = f.default;
    }
    if (v === undefined || v === null || v === '') {
      if (f.required) return { error: `${f.label} is required` };
      if (v !== undefined) data[f.name] = '';
      continue;
    }
    if (f.type === 'number' || f.type === 'money') {
      v = Number(v);
      if (!Number.isFinite(v) || v < 0 || v > 1e12) return { error: `${f.label} must be a positive number` };
    } else if (f.type === 'boolean') {
      v = v === true || v === 'true' || v === 1;
    } else if (f.type === 'items') {
      if (!Array.isArray(v) || v.length > 200 || v.some((r) => !r || typeof r !== 'object')) return { error: `${f.label} is invalid` };
    } else if (f.type === 'lines') {
      if (!Array.isArray(v) || v.length > 200) return { error: `${f.label} is invalid` };
      v = v.map((x) => String(x).slice(0, 1000));
    } else if (f.type === 'gstin' || f.type === 'pan') {
      if (typeof v !== 'string') return { error: `${f.label} is invalid` };
      v = cleanId(v);
      const problem = idProblem(f.type, v);
      if (problem) return { error: problem };
    } else {
      if (typeof v !== 'string' && typeof v !== 'number') return { error: `${f.label} is invalid` };
      v = String(v).trim();
      if (v.length > (f.type === 'textarea' ? 10000 : 500)) return { error: `${f.label} is too long` };
      if (f.type === 'select' && !f.options.includes(v)) return { error: `${f.label}: unknown option` };
      if (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return { error: `${f.label} must be a date` };
      if (f.type === 'time' && !/^\d{2}:\d{2}$/.test(v)) return { error: `${f.label} must be a time` };
      if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { error: `${f.label} is not a valid email` };
    }
    data[f.name] = v;
  }
  return { data };
}

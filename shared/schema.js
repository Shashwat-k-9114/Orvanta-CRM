// The data model. A shared core plus an industry pack produces each organisation's schema.
import { INDUSTRIES } from './industries.js';
import { STOCK_DEFAULT, STOCK_KEYS, STOCK_MODULES } from './specialist.js';
import { cleanId, idProblem, GST_STATES } from './taxids.js';
import { INDIA } from './region.js';
import { localiseSchema } from './localise.js';

/** Place of supply choices, e.g. "27-Maharashtra", in alphabetical order of state name. */
export const STATE_OPTIONS = Object.entries(GST_STATES).sort((a, b) => a[1].localeCompare(b[1])).map(([code, name]) => `${code}-${name}`);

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

/** Longest text a field takes, so a typo or a paste cannot fill the screen. */
export const MAX_LENGTH = { text: 200, textarea: 5000, phone: 20, email: 120 };

/** A phone number: digits with an optional +, spaces, brackets or dashes, and 6 to 15 digits in all. */
export const phoneProblem = (v) => {
  const s = String(v ?? '').trim();
  if (!/^\+?[0-9 ()-]+$/.test(s)) return 'can only have digits, spaces and a leading +';
  const n = s.replace(/\D/g, '').length;
  return n < 6 || n > 15 ? 'must have 6 to 15 digits' : '';
};

/**
 * Compact field notation: "name:type[*][=default] Label".
 * type is t, ta, p, e, n, m, d, tm, b, u, l, gst (GSTIN), pan, #N (exactly N digits, e.g. #14 for ABHA),
 * "a|b|c" for a choice, or ">resource" for a link.
 */
export function field(spec) {
  const [head, ...rest] = spec.split(' ');
  const [, name, rawType = 't', required, def] = head.match(/^(\w+)(?::([^*=]+))?(\*)?(?:=(.+))?$/);
  const label = rest.join(' ') || human(name.replace(/Id$/, ''));
  const out = { name, label, type: TYPES[rawType] || 'text' };
  if (rawType.startsWith('>')) Object.assign(out, { type: 'ref', to: rawType.slice(1) });
  else if (rawType.startsWith('#')) Object.assign(out, { type: 'digits', length: Number(rawType.slice(1)) || undefined });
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
      { ...field('stock:n In stock'), help: 'For goods, enter how many you have: the billing counter will not sell more than this. Leave blank for services.' }, field('reorderLevel:n Reorder level'), field('unit'), field('expiry:d Expiry'), field('hsn HSN / SAC code'), field('gstRate:n GST %'), field('notes:ta'),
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
export function buildSchema(industry, { stock, region = INDIA } = {}) {
  const pack = INDUSTRIES[industry] || INDUSTRIES.general;
  const withStock = typeof stock === 'boolean' ? stock : STOCK_DEFAULT.has(pack.slug);
  if (!region.india) {
    const own = `${pack.slug}:${withStock ? 1 : 0}:${region.code}:${region.taxRate}`;
    if (!cache.has(own)) cache.set(own, localiseSchema(buildSchema(industry, { stock: withStock }), region));
    return cache.get(own);
  }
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
      const max = f.type === 'textarea' ? 10000 : f.type === 'phone' ? MAX_LENGTH.phone : 500;
      if (v.length > max) return { error: `${f.label} is too long (up to ${max} characters)` };
      if (f.type === 'phone') { const problem = phoneProblem(v); if (problem) return { error: `${f.label} ${problem}` }; }
      if (f.type === 'digits') {
        v = v.replace(/[\s-]/g, '');
        if (!/^\d+$/.test(v)) return { error: `${f.label} can only have digits` };
        if (f.length && v.length !== f.length) return { error: `${f.label} must be ${f.length} digits` };
      }
      if (f.type === 'select' && !f.options.includes(v)) return { error: `${f.label}: unknown option` };
      if (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return { error: `${f.label} must be a date` };
      if (f.type === 'time' && !/^\d{2}:\d{2}$/.test(v)) return { error: `${f.label} must be a time` };
      if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { error: `${f.label} is not a valid email` };
    }
    data[f.name] = v;
  }
  return { data };
}

const pad = (n) => String(n).padStart(2, '0');
/** A date typed the Indian way (31-12-2026, 31/12/26, 31.12.2026), ISO, or an Excel serial number, as YYYY-MM-DD. */
export function parseDate(v, { monthFirst = false } = {}) {
  if (v === undefined || v === null || v === '') return v;
  if (typeof v === 'number' || /^\d{5}(\.\d+)?$/.test(String(v).trim())) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(v)) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = s.match(/^(\d{1,2})[-/. ](\d{1,2}|[A-Za-z]{3,9})[-/. ,]+(\d{2,4})$/);
  if (m) {
    const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    // 12/31/2026 is how Americans write it; day first everywhere else.
    if (monthFirst && /^\d+$/.test(m[2])) m = [m[0], m[2], m[1], m[3]];
    const mon = /^\d+$/.test(m[2]) ? Number(m[2]) : months.indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
    const year = m[3].length === 2 ? 2000 + Number(m[3]) - (Number(m[3]) > 50 ? 100 : 0) : Number(m[3]);
    const out = `${year}-${pad(mon)}-${pad(m[1])}`;
    const check = new Date(`${out}T00:00:00Z`);
    if (mon >= 1 && !Number.isNaN(check) && check.toISOString().slice(0, 10) === out) return out;
  }
  return s;
}

/** "₹1,200.50", "1.200,50 €" or "AED 1200" as a plain number string, using the locale's decimal mark. */
function amount(v, locale = 'en-IN') {
  const decimal = new Intl.NumberFormat(locale).formatToParts(1.5).find((p) => p.type === 'decimal')?.value || '.';
  const digits = String(v).replace(/^\s*rs\.?/i, '').replace(/[^\d.,\-]/g, '');
  return decimal === ',' ? digits.replace(/\./g, '').replace(',', '.') : digits.replace(/,/g, '');
}

const loose = (v) => String(v).toLowerCase().replace(/[^a-z0-9]/g, '');
/** Match what someone typed in a spreadsheet to one of a field's choices: by value, label, state name or GST code. */
export function matchOption(f, v) {
  const s = String(v).trim();
  if (f.options.includes(s)) return s;
  const want = loose(s);
  if (!want) return s;
  const hit = f.options.find((o) => loose(o) === want || loose(o.replace(/^\d\d-/, '')) === want || (/^\d{1,2}$/.test(s) && o.startsWith(`${pad(s)}-`)));
  return hit || s;
}

/** Tidy one row from a spreadsheet before it is validated: dates, choices, yes/no and amounts written with commas or ₹. */
export function coerceRow(def, row, options = {}) {
  const out = { ...row };
  for (const f of def.fields) {
    const v = out[f.name];
    if (v === undefined || v === null || v === '') continue;
    if (f.type === 'date') out[f.name] = parseDate(v, options);
    else if (f.type === 'select') out[f.name] = matchOption(f, v);
    else if (f.type === 'boolean') out[f.name] = /^(y|yes|true|1|haan|ha)$/i.test(String(v).trim());
    else if ((f.type === 'number' || f.type === 'money') && typeof v === 'string') out[f.name] = amount(v, options.locale);
    else if (f.type === 'lines' && typeof v === 'string') out[f.name] = v.split(/[;\n]/).map((x) => x.trim()).filter(Boolean);
    else if (typeof v === 'number' && !['number', 'money'].includes(f.type)) out[f.name] = String(v);
  }
  return out;
}

// GSTR-1 for a month, in the CSV layout of the GST offline tool: B2B, B2CL, B2CS and the HSN summary.
// It prepares the return for the business's CA; it does not file it.
import { computeTotals, round2, roundMoney } from '../shared/money.js';
import { region } from '../shared/region.js';
import { GST_STATES, gstState, cleanId } from '../shared/taxids.js';
import { MANAGERS } from '../shared/schema.js';
import { entitlement, featureBlock } from '../shared/pricing.js';
import { json, fail } from './util.js';
import { store, loadPricing, audit } from './store.js';

// Inter-state sales to unregistered buyers above this invoice value are reported invoice by invoice (B2CL).
// ₹1 lakh since August 2024; confirm with the CA if it changes.
export const B2CL_LIMIT = 100000;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const gstDate = (d) => `${d.slice(8, 10)}-${MONTHS[Number(d.slice(5, 7)) - 1]}-${d.slice(0, 4)}`;
const pos = (code) => (code && GST_STATES[code] ? `${code}-${GST_STATES[code]}` : '');
const csv = (head, rows) => [head, ...rows].map((r) => r.map((v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}).join(',')).join('\n') + '\n';

/** The customer's state code: from their GSTIN, else the state on their record. */
const customerState = (c) => gstState(c?.gstin) || String(c?.state || '').slice(0, 2);

export async function gstr1(api, month) {
  if (!/^\d{4}-\d{2}$/.test(month)) fail(400, 'Choose a month like 2026-11');
  const company = JSON.parse(api.org.settings).company || {};
  const home = gstState(company.gstin) || company.state || '';
  if (!company.gstin) fail(400, 'Add your GSTIN in Settings first. GST returns are only for registered businesses.');
  const customers = Object.fromEntries((await api.list('customers')).map((c) => [c.id, c]));
  const inMonth = (d) => String(d || '').startsWith(month);

  const b2b = [];
  const b2cl = [];
  const b2cs = new Map(); // "pos|rate" → taxable
  const hsn = new Map(); // "hsn|rate" → totals
  const skipped = [];
  const addHsn = (code, desc, qty, taxable, rate, inter) => {
    const key = `${code || 'NA'}|${rate}`;
    const h = hsn.get(key) || { code: code || '', desc: desc || '', qty: 0, value: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0, rate };
    const tax = round2((taxable * rate) / 100);
    Object.assign(h, { qty: h.qty + qty, taxable: round2(h.taxable + taxable), value: round2(h.value + taxable + tax) });
    if (inter) h.igst = round2(h.igst + tax); else { h.cgst = round2(h.cgst + tax / 2); h.sgst = round2(h.sgst + tax / 2); }
    hsn.set(key, h);
  };
  const addB2cs = (state, rate, taxable) => {
    const key = `${state}|${rate}`;
    b2cs.set(key, round2((b2cs.get(key) || 0) + taxable));
  };

  // Tax invoices.
  for (const inv of await api.list('invoices')) {
    if (!inMonth(inv.date) || inv.status === 'cancelled' || inv.docType !== 'tax-invoice') continue;
    const t = computeTotals(inv);
    const rate = Number(inv.gstRate) || 0;
    const c = customers[inv.customerId];
    const state = customerState(c) || (inv.supplyType === 'inter' ? '' : home);
    const inter = inv.supplyType === 'inter';
    if (inter && !state) { skipped.push(`${inv.number}: inter-state, but the customer has no GSTIN or state`); continue; }
    const share = t.subtotal ? t.taxable / t.subtotal : 0;
    for (const it of inv.items || []) {
      const value = (Number(it.qty) || 0) * (Number(it.price) || 0);
      addHsn(it.hsn, it.desc, Number(it.qty) || 0, round2(value * share), rate, inter);
    }
    if (c?.gstin) {
      b2b.push([cleanId(c.gstin), c.name, inv.number, gstDate(inv.date), t.total, pos(state), 'N', '', 'Regular B2B', '', rate, t.taxable, 0]);
    } else if (inter && t.total > B2CL_LIMIT) {
      b2cl.push([inv.number, gstDate(inv.date), t.total, pos(state), '', rate, t.taxable, 0, '']);
    } else addB2cs(state || home, rate, t.taxable);
  }

  // Counter bills are tax-inclusive and treated as sales to consumers within the state unless the customer says otherwise.
  for (const bill of await api.list('sales')) {
    if (!inMonth(bill.date) || !(Number(bill.taxAmount) > 0)) continue;
    const c = customers[bill.customerId];
    const state = customerState(c) || home;
    const gross = (bill.lines || []).reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.price) || 0), 0);
    const factor = gross ? (gross - (Number(bill.discount) || 0)) / gross : 0;
    for (const l of bill.lines || []) {
      const rate = Number(l.gstRate) || 0;
      if (!rate) continue;
      const taxable = round2(((Number(l.qty) || 0) * (Number(l.price) || 0) * factor * 100) / (100 + rate));
      addHsn(l.hsn, l.desc, Number(l.qty) || 0, taxable, rate, state !== home);
      if (c?.gstin) b2b.push([cleanId(c.gstin), c.name, bill.number, gstDate(bill.date), bill.total, pos(state), 'N', '', 'Regular B2B', '', rate, taxable, 0]);
      else addB2cs(state, rate, taxable);
    }
  }

  // Credit notes: to registered buyers in CDNR; to consumers they reduce the B2CS total.
  const cdnr = [];
  if (api.schema.creditnotes) {
    const invoices = Object.fromEntries((await api.list('invoices')).map((i) => [i.id, i]));
    for (const n of await api.list('creditnotes')) {
      if (!inMonth(n.date)) continue;
      const inv = invoices[n.invoiceId];
      const bill = !inv && n.saleId ? await api.get('sales', n.saleId) : null;
      const rate = Number(inv?.gstRate ?? bill?.lines?.find((l) => l.gstRate)?.gstRate) || 0;
      const amount = Number(n.amount) || 0;
      const taxable = round2(Number(n.gstAmount) > 0 ? amount - Number(n.gstAmount) : (amount * 100) / (100 + rate));
      const c = customers[n.customerId];
      const state = customerState(c) || home;
      if (c?.gstin) cdnr.push([cleanId(c.gstin), c.name, n.number, gstDate(n.date), 'C', pos(state), 'N', 'Regular B2B', amount, '', rate, taxable, 0]);
      else addB2cs(state, rate, -taxable);
    }
  }

  const files = {
    'cdnr.csv': csv(['GSTIN/UIN of Recipient', 'Receiver Name', 'Note Number', 'Note Date', 'Note Type', 'Place Of Supply', 'Reverse Charge', 'Note Supply Type', 'Note Value', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount'], cdnr),
    'b2b.csv': csv(['GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply', 'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type', 'E-Commerce GSTIN', 'Rate', 'Taxable Value', 'Cess Amount'], b2b),
    'b2cl.csv': csv(['Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN'], b2cl),
    'b2cs.csv': csv(['Type', 'Place Of Supply', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN'], [...b2cs].map(([k, v]) => { const [st, rate] = k.split('|'); return ['OE', pos(st), '', Number(rate), v, 0, '']; })),
    'hsn.csv': csv(['HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value', 'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount'],
      [...hsn.values()].map((h) => [h.code, h.desc.slice(0, 30), 'NOS-NUMBERS', h.qty, h.value, h.rate, h.taxable, h.igst, h.cgst, h.sgst, 0])),
  };
  const sum = (rows, i) => round2(rows.reduce((s, r) => s + Number(r[i] || 0), 0));
  const allHsn = [...hsn.values()];
  return {
    month, gstin: company.gstin,
    summary: {
      b2b: { count: b2b.length, taxable: sum(b2b, 11) },
      b2cl: { count: b2cl.length, taxable: sum(b2cl, 6) },
      cdnr: { count: cdnr.length, taxable: sum(cdnr, 11) },
      b2cs: { count: b2cs.size, taxable: round2([...b2cs.values()].reduce((s, v) => s + v, 0)) },
      tax: { igst: round2(allHsn.reduce((s, h) => s + h.igst, 0)), cgst: round2(allHsn.reduce((s, h) => s + h.cgst, 0)), sgst: round2(allHsn.reduce((s, h) => s + h.sgst, 0)) },
      missingHsn: allHsn.filter((h) => !h.code).length,
    },
    skipped, files,
  };
}

/* ---------------- Tally ---------------- */

const xml = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const amt = (v) => (Math.round(v * 100) / 100).toFixed(2);
export const TALLY_LEDGERS = { sales: 'Sales', cgst: 'Output CGST', sgst: 'Output SGST', igst: 'Output IGST', roundOff: 'Round Off', cash: 'Cash' };

/** One Tally sales voucher. Debits are negative and credits positive, as Tally imports them. */
function voucher({ date, number, party, narration, taxable, cgst, sgst, igst, total }) {
  const L = TALLY_LEDGERS;
  const round = round2(total - taxable - cgst - sgst - igst);
  const entries = [[party, -total, 'Yes'], [L.sales, taxable, 'No'], [L.cgst, cgst, 'No'], [L.sgst, sgst, 'No'], [L.igst, igst, 'No'], [L.roundOff, round, 'No']]
    .filter(([, v], i) => i < 2 || Math.abs(v) >= 0.005);
  return `<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER VCHTYPE="Sales" ACTION="Create"><DATE>${date.replace(/-/g, '')}</DATE><VOUCHERTYPENAME>Sales</VOUCHERTYPENAME><VOUCHERNUMBER>${xml(number)}</VOUCHERNUMBER><PARTYLEDGERNAME>${xml(party)}</PARTYLEDGERNAME><PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW><NARRATION>${xml(narration)}</NARRATION>${
    entries.map(([name, v, deemed]) => `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${xml(name)}</LEDGERNAME><ISDEEMEDPOSITIVE>${v < 0 ? 'Yes' : deemed === 'Yes' ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE><AMOUNT>${amt(v)}</AMOUNT></ALLLEDGERENTRIES.LIST>`).join('')}</VOUCHER></TALLYMESSAGE>`;
}

/** Sales vouchers for invoices and bills in a month, plus party ledgers, as one Tally import file. */
export async function tallyXml(api, month) {
  if (!/^\d{4}-\d{2}$/.test(month)) fail(400, 'Choose a month like 2026-11');
  const company = JSON.parse(api.org.settings).company || {};
  const customers = Object.fromEntries((await api.list('customers')).map((c) => [c.id, c]));
  const parties = new Set();
  const out = [];
  for (const inv of await api.list('invoices')) {
    if (!String(inv.date).startsWith(month) || inv.status === 'cancelled' || inv.docType === 'proforma') continue;
    const t = computeTotals(inv);
    const party = customers[inv.customerId]?.name || 'Sundry customer';
    parties.add(party);
    out.push(voucher({ date: inv.date, number: inv.number, party, narration: `Invoice ${inv.number}`, taxable: t.taxable, cgst: t.cgst, sgst: t.sgst, igst: t.igst, total: t.total }));
  }
  for (const bill of await api.list('sales')) {
    if (!String(bill.date).startsWith(month) || bill.status === 'cancelled') continue;
    const tax = Number(bill.taxAmount) || 0;
    const party = bill.status === 'due' ? (customers[bill.customerId]?.name || bill.customerName || 'Sundry customer') : TALLY_LEDGERS.cash;
    if (party !== TALLY_LEDGERS.cash) parties.add(party);
    const cgst = round2(tax / 2);
    out.push(voucher({ date: bill.date, number: bill.number, party, narration: `Counter bill ${bill.number}${bill.mode ? ` (${bill.mode})` : ''}`, taxable: round2(bill.total - tax), cgst, sgst: round2(tax - cgst), igst: 0, total: Number(bill.total) || 0 }));
  }
  const ledgers = [...parties].map((p) => `<TALLYMESSAGE xmlns:UDF="TallyUDF"><LEDGER NAME="${xml(p)}" ACTION="Create"><NAME.LIST><NAME>${xml(p)}</NAME></NAME.LIST><PARENT>Sundry Debtors</PARENT></LEDGER></TALLYMESSAGE>`);
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>All Masters</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${xml(company.legalName || api.org.name)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA>${ledgers.join('')}${out.join('')}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>\n`;
  return { vouchers: out.length, parties: parties.size, body };
}

/**
 * The sales tax a business collected between two dates, by rate: what a VAT, GST or sales tax return asks for.
 * Invoices are tax-exclusive and bills tax-inclusive, so both are brought to the same footing. Used outside India.
 */
export async function taxSummary(api, from, to) {
  for (const d of [from, to]) if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) fail(400, 'Choose the first and last day');
  const inside = (d) => d >= from && d <= to;
  const rates = new Map();
  const rows = [];
  const add = (rate, taxable, tax, sign = 1) => {
    const r = rates.get(rate) || { rate, taxable: 0, tax: 0 };
    r.taxable = roundMoney(r.taxable + sign * taxable); r.tax = roundMoney(r.tax + sign * tax);
    rates.set(rate, r);
  };
  const people = Object.fromEntries((await api.list('customers')).map((c) => [c.id, c]));
  for (const inv of await api.list('invoices')) {
    if (!inside(inv.date) || inv.status === 'cancelled' || inv.docType === 'proforma') continue;
    const t = computeTotals(inv);
    add(Number(inv.gstRate) || 0, t.taxable, t.gst);
    rows.push({ date: inv.date, number: inv.number, customer: people[inv.customerId]?.name || '', taxId: people[inv.customerId]?.gstin || '', net: t.taxable, tax: t.gst, total: t.total });
  }
  for (const bill of await api.list('sales')) {
    if (!inside(bill.date) || bill.status === 'cancelled') continue;
    const gross = bill.lines.reduce((s, l) => s + l.qty * l.price, 0);
    const factor = gross ? bill.total / gross : 0;
    for (const l of bill.lines) {
      const rate = Number(l.gstRate) || 0;
      const value = l.qty * l.price * factor;
      const net = value / (1 + rate / 100);
      add(rate, net, value - net);
    }
    rows.push({ date: bill.date, number: bill.number, customer: bill.customerName || '', taxId: people[bill.customerId]?.gstin || '', net: roundMoney(bill.total - (Number(bill.taxAmount) || 0)), tax: Number(bill.taxAmount) || 0, total: bill.total });
  }
  if (api.schema.creditnotes) {
    for (const n of await api.list('creditnotes')) {
      if (!inside(n.date)) continue;
      const tax = Number(n.gstAmount) || 0;
      const net = (Number(n.amount) || 0) - tax;
      add(net ? Math.round((tax / net) * 1000) / 10 : 0, net, tax, -1);
      rows.push({ date: n.date, number: n.number, customer: people[n.customerId]?.name || '', taxId: people[n.customerId]?.gstin || '', net: -net, tax: -tax, total: -n.amount });
    }
  }
  const byRate = [...rates.values()].sort((a, b) => b.rate - a.rate);
  const sum = (k) => roundMoney(byRate.reduce((s, r) => s + r[k], 0));
  return { from, to, byRate, net: sum('taxable'), tax: sum('tax'), rows: rows.sort((a, b) => a.date.localeCompare(b.date)) };
}

export async function gstRoutes(request, env, { user, org }, kind) {
  if (request.method !== 'GET') fail(405, 'Method not allowed');
  if (![...MANAGERS, 'accounts'].includes(user.role)) fail(403, 'Only owners, managers and accounts can export accounts');
  const ent = entitlement(org, await loadPricing(env.db));
  const month = new URL(request.url).searchParams.get('month') || '';
  if (kind === 'summary') {
    const q = new URL(request.url).searchParams;
    const out = await taxSummary(store(env.db, org), q.get('from') || '', q.get('to') || '');
    await audit(env.db, org.id, user, 'export', 'tax report', null, `${out.from} to ${out.to}`);
    return json(out);
  }
  if (!region().india) fail(404, 'This report is for businesses in India');
  if (kind === 'gstr1') {
    const block = featureBlock(ent, 'gst');
    if (block) fail(402, block);
    const out = await gstr1(store(env.db, org), month);
    await audit(env.db, org.id, user, 'export', 'gstr1', null, month);
    return json(out);
  }
  if (kind === 'tally') {
    const block = featureBlock(ent, 'tally');
    if (block) fail(402, block);
    const out = await tallyXml(store(env.db, org), month);
    await audit(env.db, org.id, user, 'export', 'tally', null, `${month}: ${out.vouchers} vouchers`);
    return new Response(out.body, { headers: { 'content-type': 'application/xml; charset=utf-8', 'content-disposition': `attachment; filename="tally-${month}.xml"`, 'x-vouchers': String(out.vouchers) } });
  }
  return fail(404, 'Not found');
}

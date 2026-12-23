// All quotation / invoice arithmetic. The server recomputes with this on every write.
import { region, formatMoney, currencyDigits, localDate } from './region.js';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const round2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;

/** Rounds to the smallest unit the currency has: paise and cents, whole yen, thousandths of a dinar. */
export const roundMoney = (v) => { const p = 10 ** currencyDigits(region().currency); return Math.round((v + Number.EPSILON) * p) / p; };

export function lineUnitPrice(item, markupPct) {
  if (item.price !== undefined && item.price !== null && item.price !== '') return num(item.price);
  return roundMoney(num(item.cost) * (1 + num(markupPct) / 100));
}

/** GST and TCS rates are per document so they can follow the current rules and the CA's advice. */
export function computeTotals(doc = {}) {
  const items = Array.isArray(doc.items) ? doc.items : [];
  let subtotal = 0;
  let cost = 0;
  for (const it of items) {
    const qty = num(it.qty);
    subtotal += qty * lineUnitPrice(it, doc.markupPct);
    cost += qty * num(it.cost);
  }
  const { india } = region();
  subtotal = roundMoney(subtotal);
  // Discount is an amount, or a percentage of the subtotal when discountType is 'percent'.
  const discountPct = doc.discountType === 'percent' ? Math.min(100, Math.max(0, num(doc.discount))) : 0;
  const discount = doc.discountType === 'percent' ? roundMoney((subtotal * discountPct) / 100) : Math.min(subtotal, Math.max(0, num(doc.discount)));
  const taxable = roundMoney(subtotal - discount);
  const gst = roundMoney((taxable * Math.max(0, num(doc.gstRate))) / 100);
  // Only Indian GST splits into central, state and integrated parts; everywhere else the tax is one line.
  const interState = doc.supplyType === 'inter';
  const cgst = !india || interState ? 0 : round2(gst / 2);
  const sgst = !india || interState ? 0 : round2(gst - cgst);
  const igst = india && interState ? gst : 0;
  const tcs = india ? round2(((taxable + gst) * Math.max(0, num(doc.tcsRate))) / 100) : 0;
  const exact = roundMoney(taxable + gst + tcs);
  // Rounding an invoice to the whole rupee is an Indian habit; other countries bill to the cent.
  const total = india ? Math.round(exact) : exact;
  return {
    subtotal, discount, discountPct, taxable, gst, cgst, sgst, igst, tcs,
    roundOff: roundMoney(total - exact), total,
    cost: roundMoney(cost), margin: roundMoney(taxable - cost),
    marginPct: taxable > 0 ? round2(((taxable - cost) / taxable) * 100) : 0,
  };
}

/** A bill discount entered as an amount or as a percentage, returned as an amount (never more than the bill). */
export function discountAmount(gross, discount, type) {
  const d = Math.max(0, num(discount));
  return type === 'percent' ? roundMoney((gross * Math.min(100, d)) / 100) : Math.min(gross, d);
}

/** An amount in the business's own currency. */
export const cash = (v) => formatMoney(num(v));

/** The year part of a document number: the April to March year in India (26-27), the calendar year elsewhere. */
export function fyLabel(date = new Date()) {
  if (!region().india) return localDate(date).slice(0, 4);
  const ist = new Date(date.getTime() + 330 * 60000);
  const y = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? y : y - 1;
  return `${String(start).slice(2)}-${String(start + 1).slice(2)}`;
}

/** Today where the business is. */
export const todayLocal = (date = new Date()) => localDate(date);

// All quotation / invoice arithmetic. The server recomputes with this on every write.
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const round2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;

export function lineUnitPrice(item, markupPct) {
  if (item.price !== undefined && item.price !== null && item.price !== '') return num(item.price);
  return round2(num(item.cost) * (1 + num(markupPct) / 100));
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
  subtotal = round2(subtotal);
  // Discount is a rupee amount, or a percentage of the subtotal when discountType is 'percent'.
  const discountPct = doc.discountType === 'percent' ? Math.min(100, Math.max(0, num(doc.discount))) : 0;
  const discount = doc.discountType === 'percent' ? round2((subtotal * discountPct) / 100) : Math.min(subtotal, Math.max(0, num(doc.discount)));
  const taxable = round2(subtotal - discount);
  const gst = round2((taxable * Math.max(0, num(doc.gstRate))) / 100);
  const interState = doc.supplyType === 'inter';
  const cgst = interState ? 0 : round2(gst / 2);
  const sgst = interState ? 0 : round2(gst - cgst);
  const igst = interState ? gst : 0;
  const tcs = round2(((taxable + gst) * Math.max(0, num(doc.tcsRate))) / 100);
  const exact = round2(taxable + gst + tcs);
  const total = Math.round(exact);
  return {
    subtotal, discount, discountPct, taxable, gst, cgst, sgst, igst, tcs,
    roundOff: round2(total - exact), total,
    cost: round2(cost), margin: round2(taxable - cost),
    marginPct: taxable > 0 ? round2(((taxable - cost) / taxable) * 100) : 0,
  };
}

/** A bill discount entered as rupees or as a percentage, returned in rupees (never more than the bill). */
export function discountAmount(gross, discount, type) {
  const d = Math.max(0, num(discount));
  return type === 'percent' ? round2((gross * Math.min(100, d)) / 100) : Math.min(gross, d);
}

export const inr = (v) => '₹' + num(v).toLocaleString('en-IN', { maximumFractionDigits: 2 });

/** Indian financial year label, e.g. 26-27 for 1 Apr 2026 – 31 Mar 2027. */
export function fyLabel(date = new Date()) {
  const ist = new Date(date.getTime() + 330 * 60000);
  const y = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? y : y - 1;
  return `${String(start).slice(2)}-${String(start + 1).slice(2)}`;
}

export const todayIST = (date = new Date()) => new Date(date.getTime() + 330 * 60000).toISOString().slice(0, 10);

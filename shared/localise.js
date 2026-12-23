// Turns an edition written for India into the same edition for any other country:
// Indian-only fields go, tax words follow the country, and a few choices are swapped.

const DROP = new Set(['pan', 'tan', 'cin', 'udin', 'abha', 'tcs', 'tcsRate', 'supplyType', 'ewayBill', 'distanceKm', 'pucExpiry', 'section', 'foreign', 'hsn']);

const OPTIONS = {
  mode: { drop: ['upi'], add: ['mobile-money'], default: 'bank-transfer', when: 'upi' },
  platform: { when: 'swiggy', options: ['uber-eats', 'doordash', 'deliveroo', 'own-website', 'phone', 'other'], default: 'own-website' },
  idType: { when: 'aadhaar', options: ['passport', 'national-id', 'driving-licence', 'residence-permit', 'other'] },
  wantBhk: { when: '1BHK', options: ['studio', '1-bed', '2-bed', '3-bed', '4-bed', '5-bed+'] },
  bhk: { when: '1BHK', options: ['studio', '1-bed', '2-bed', '3-bed', '4-bed', '5-bed+', 'not-applicable'] },
  kind: { when: 'gst', options: ['tax-return', 'payroll', 'accounts', 'audit', 'other'], default: 'other' },
};

const LABELS = {
  'UTR / reference': 'Reference', 'UTR / cheque number': 'Payment reference', MRP: 'List price', UHID: 'Patient ID', 'Insurer / TPA': 'Insurer',
  'Cashless (insurance / TPA)': 'Direct billing to insurer', 'BHK wanted': 'Bedrooms wanted', BHK: 'Bedrooms', 'RERA number': 'Registration number',
  'RERA registration': 'Licence number', 'Services (GST, TDS, ITR, ROC, Audit)': 'Services', 'LR number': 'Waybill number',
  'Package (₹ a year)': 'Yearly pay', 'OPD appointments': 'Outpatient appointments', 'OPD notes': 'Outpatient notes', 'OPD note': 'Outpatient note',
  'Delivery challans': 'Delivery notes', 'Delivery challan': 'Delivery note', 'Donations & 80G receipts': 'Donations & receipts',
};

const FOOTERS = {
  creditnotes: 'This credit note reduces the invoice named above.',
  donations: 'Thank you for your donation. Please keep this receipt for your records.',
};

/** Words used for each trade outside India. */
export const TRADE_NAMES = {
  msme: 'Wholesale & distribution', professional: 'Accounting, legal & consulting', nonprofit: 'Nonprofits & charities',
};
export const tradeName = (pack, r) => (r.india ? pack.name : TRADE_NAMES[pack.slug] || pack.name);

const IMPERIAL = new Set(['US', 'GB', 'IN', 'AE', 'PK', 'BD', 'CA', 'HK', 'SG', 'MY']);

function localField(f, r) {
  if (DROP.has(f.name)) return null;
  const out = { ...f };
  if (out.type === 'pan') return null;
  if (f.name === 'gstin') return { name: 'gstin', label: r.taxId, type: 'text' };
  if (f.name === 'state' && f.type === 'select') return { name: 'state', label: 'State, province or region', type: 'text' };
  if (f.name === 'gstRate') { out.label = `${r.tax} %`; if (f.default !== undefined) out.default = r.taxRate; }
  if (f.name === 'gstAmount') out.label = `${r.tax} in it`;
  if (f.label === 'Amount incl. GST') out.label = `Amount incl. ${r.tax}`;
  if (f.name === 'discount' && /₹/.test(f.label)) out.label = 'Discount (amount or %)';
  if (f.name === 'nationality') delete out.default;
  if (LABELS[f.label]) out.label = LABELS[f.label];
  if (!IMPERIAL.has(r.code)) out.label = out.label.replace('sq ft', 'm²');
  if (r.code !== 'US') out.label = out.label.replace('°F', '°C');
  const o = OPTIONS[f.name];
  if (o && f.options?.includes(o.when)) {
    out.options = o.options || [...f.options.filter((x) => !o.drop.includes(x)), ...o.add];
    if (f.default !== undefined) out.default = o.default ?? out.options[0];
  }
  if (f.columns) out.columns = f.columns.filter((c) => c.key !== 'hsn');
  return out;
}

/** One edition's sections, rewritten for region `r`. India is returned untouched. */
export function localiseSchema(schema, r) {
  if (r.india) return schema;
  return Object.fromEntries(Object.entries(schema).map(([key, def]) => {
    const fields = def.fields.map((f) => localField(f, r)).filter(Boolean);
    const names = new Set(fields.map((f) => f.name));
    const doc = def.doc && {
      ...def.doc, title: LABELS[def.doc.title] || def.doc.title,
      ...(def.doc.show && { show: def.doc.show.filter((n) => names.has(n)) }),
      ...(FOOTERS[key] && { footer: FOOTERS[key] }),
      ...(key === 'stays' && { footer: 'I agree to the hotel’s terms, check-out time and house rules.' }),
    };
    return [key, {
      ...def, fields, label: LABELS[def.label] || def.label, one: LABELS[def.one] || def.one,
      list: def.list.filter((n) => names.has(n) || n === 'total'), ...(doc && { doc }),
    }];
  }));
}

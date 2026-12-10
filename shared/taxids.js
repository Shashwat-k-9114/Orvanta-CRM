// Indian tax identifiers: GSTIN (15 characters) and PAN (10 characters).

const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** GST state codes, used for place of supply (CGST + SGST inside a state, IGST across states). */
export const GST_STATES = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana',
  '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland',
  '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand',
  '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat', '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh', '97': 'Other territory', '99': 'Centre jurisdiction',
};

/** Upper-case and drop spaces, dots and dashes people paste in. */
export const cleanId = (v) => String(v ?? '').toUpperCase().replace(/[\s.\-/]/g, '');

const PAN_RE = /^[A-Z]{3}[ABCFGHJLPT][A-Z][0-9]{4}[A-Z]$/;
const GSTIN_RE = /^[0-9]{2}[A-Z]{3}[ABCFGHJLPT][A-Z][0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export const isPAN = (v) => PAN_RE.test(cleanId(v));

/** The GSTIN check character, from the first 14 characters (GSTN's published mod-36 method). */
export function gstinCheckChar(first14) {
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const value = CHARS.indexOf(first14[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(value / 36) + (value % 36);
  }
  return CHARS[(36 - (sum % 36)) % 36];
}

export function isGSTIN(v) {
  const g = cleanId(v);
  return GSTIN_RE.test(g) && !!GST_STATES[g.slice(0, 2)] && gstinCheckChar(g.slice(0, 14)) === g[14];
}

/** Two-digit state code from a GSTIN, or '' when it is not a valid GSTIN. */
export const gstState = (v) => (isGSTIN(v) ? cleanId(v).slice(0, 2) : '');

/** A sentence explaining what is wrong, or '' when the value is fine (blank counts as fine). */
export function idProblem(kind, v) {
  const s = cleanId(v);
  if (!s) return '';
  if (kind === 'pan') {
    if (s.length !== 10) return `PAN must be exactly 10 characters (you entered ${s.length})`;
    return isPAN(s) ? '' : 'PAN must look like ABCPE1234F: 5 letters (the 4th shows the holder type, such as P for a person or C for a company), 4 digits, 1 letter';
  }
  if (s.length !== 15) return `GSTIN must be exactly 15 characters (you entered ${s.length})`;
  if (!GSTIN_RE.test(s)) return 'GSTIN must be a 2-digit state code, the 10-character PAN, then 3 more characters, like 27ABCPE1234F1ZB';
  if (!GST_STATES[s.slice(0, 2)]) return `GSTIN starts with ${s.slice(0, 2)}, which is not a GST state code`;
  return gstinCheckChar(s.slice(0, 14)) === s[14] ? '' : 'This GSTIN fails its check digit. Please check for a typing mistake';
}

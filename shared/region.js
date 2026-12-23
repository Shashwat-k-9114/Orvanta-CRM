// Where a business operates: its country decides currency, tax words, phone code, dates and time zone.
// Everything that prints money or a date asks region(). On the server each request has its own region
// (server/region.js); in the browser there is one, set after sign-in.

// code: currency, dialling code, tax name, usual standard rate (a starting point the owner can change), tax ID name, time zone, locale
// A missing rate means it varies by state or city, or there is no such tax: the owner sets it.
const RAW = `
AE AED 971 VAT 5 TRN Asia/Dubai en-AE|AF AFN 93 BRT - TIN Asia/Kabul en|AL ALL 355 VAT 20 NIPT Europe/Tirane sq-AL|AM AMD 374 VAT 20 TIN Asia/Yerevan hy-AM
AO AOA 244 IVA 14 NIF Africa/Luanda pt-AO|AR ARS 54 IVA 21 CUIT America/Argentina/Buenos_Aires es-AR|AT EUR 43 USt 20 UID Europe/Vienna de-AT|AU AUD 61 GST 10 ABN Australia/Sydney en-AU
AZ AZN 994 VAT 18 TIN Asia/Baku az-AZ|BA BAM 387 PDV 17 PDV_ID Europe/Sarajevo bs-BA|BB BBD 1246 VAT 17.5 TAMIS_No. America/Barbados en-BB|BD BDT 880 VAT 15 BIN Asia/Dhaka en-BD
BE EUR 32 VAT 21 VAT_number Europe/Brussels nl-BE|BF XOF 226 TVA 18 IFU Africa/Ouagadougou fr-BF|BG EUR 359 VAT 20 VAT_number Europe/Sofia bg-BG|BH BHD 973 VAT 10 VAT_number Asia/Bahrain en-BH
BI BIF 257 TVA 18 NIF Africa/Bujumbura fr-BI|BJ XOF 229 TVA 18 IFU Africa/Porto-Novo fr-BJ|BN BND 673 Tax - Tax_ID Asia/Brunei ms-BN|BO BOB 591 IVA 13 NIT America/La_Paz es-BO
BR BRL 55 Tax - CNPJ America/Sao_Paulo pt-BR|BS BSD 1242 VAT 10 TIN America/Nassau en-BS|BT BTN 975 GST 5 TPN Asia/Thimphu en-BT|BW BWP 267 VAT 14 TIN Africa/Gaborone en-BW
BZ BZD 501 GST 12.5 TIN America/Belize en-BZ|CA CAD 1 GST/HST - BN America/Toronto en-CA|CD CDF 243 TVA 16 NIF Africa/Kinshasa fr-CD|CG XAF 242 TVA 18 NIU Africa/Brazzaville fr-CG
CH CHF 41 MWST 8.1 UID Europe/Zurich de-CH|CI XOF 225 TVA 18 NCC Africa/Abidjan fr-CI|CL CLP 56 IVA 19 RUT America/Santiago es-CL|CM XAF 237 TVA 19.25 NIU Africa/Douala fr-CM
CN CNY 86 VAT 13 USCC Asia/Shanghai zh-CN|CO COP 57 IVA 19 NIT America/Bogota es-CO|CR CRC 506 IVA 13 Cédula_jurídica America/Costa_Rica es-CR|CV CVE 238 IVA 15 NIF Atlantic/Cape_Verde pt-CV
CY EUR 357 VAT 19 VAT_number Asia/Nicosia el-CY|CZ CZK 420 DPH 21 DIČ Europe/Prague cs-CZ|DE EUR 49 USt 19 USt-IdNr. Europe/Berlin de-DE|DJ DJF 253 TVA 10 NIF Africa/Djibouti fr-DJ
DK DKK 45 moms 25 CVR Europe/Copenhagen da-DK|DO DOP 1809 ITBIS 18 RNC America/Santo_Domingo es-DO|DZ DZD 213 TVA 19 NIF Africa/Algiers fr-DZ|EC USD 593 IVA 15 RUC America/Guayaquil es-EC
EE EUR 372 VAT 24 KMKR Europe/Tallinn et-EE|EG EGP 20 VAT 14 Tax_ID Africa/Cairo ar-EG|ES EUR 34 IVA 21 NIF Europe/Madrid es-ES|ET ETB 251 VAT 15 TIN Africa/Addis_Ababa en-ET
FI EUR 358 ALV 25.5 Y-tunnus Europe/Helsinki fi-FI|FJ FJD 679 VAT 12.5 TIN Pacific/Fiji en-FJ|FR EUR 33 TVA 20 N°_TVA Europe/Paris fr-FR|GA XAF 241 TVA 18 NIF Africa/Libreville fr-GA
GB GBP 44 VAT 20 VAT_number Europe/London en-GB|GE GEL 995 VAT 18 TIN Asia/Tbilisi ka-GE|GH GHS 233 VAT 20 TIN Africa/Accra en-GH|GM GMD 220 VAT 15 TIN Africa/Banjul en-GM
GN GNF 224 TVA 18 NIF Africa/Conakry fr-GN|GR EUR 30 ΦΠΑ 24 ΑΦΜ Europe/Athens el-GR|GT GTQ 502 IVA 12 NIT America/Guatemala es-GT|GY GYD 592 VAT 14 TIN America/Guyana en-GY
HK HKD 852 Tax - BR_number Asia/Hong_Kong en-HK|HN HNL 504 ISV 15 RTN America/Tegucigalpa es-HN|HR EUR 385 PDV 25 OIB Europe/Zagreb hr-HR|HT HTG 509 TCA 10 NIF America/Port-au-Prince fr-HT
HU HUF 36 ÁFA 27 Adószám Europe/Budapest hu-HU|ID IDR 62 PPN 11 NPWP Asia/Jakarta id-ID|IE EUR 353 VAT 23 VAT_number Europe/Dublin en-IE|IL ILS 972 VAT 18 VAT_number Asia/Jerusalem he-IL
IN INR 91 GST 18 GSTIN Asia/Kolkata en-IN|IQ IQD 964 Tax - TIN Asia/Baghdad ar-IQ|IS ISK 354 VSK 24 VSK_number Atlantic/Reykjavik is-IS|IT EUR 39 IVA 22 Partita_IVA Europe/Rome it-IT
JM JMD 1876 GCT 15 TRN America/Jamaica en-JM|JO JOD 962 GST 16 TIN Asia/Amman ar-JO|JP JPY 81 消費税 10 登録番号 Asia/Tokyo ja-JP|KE KES 254 VAT 16 KRA_PIN Africa/Nairobi en-KE
KG KGS 996 VAT 12 TIN Asia/Bishkek ky-KG|KH KHR 855 VAT 10 TIN Asia/Phnom_Penh km-KH|KR KRW 82 VAT 10 BRN Asia/Seoul ko-KR|KW KWD 965 Tax - Tax_ID Asia/Kuwait ar-KW
KZ KZT 7 VAT 16 BIN Asia/Almaty kk-KZ|LA LAK 856 VAT 10 TIN Asia/Vientiane lo-LA|LB LBP 961 VAT 11 VAT_number Asia/Beirut ar-LB|LI CHF 423 MWST 8.1 UID Europe/Vaduz de-LI
LK LKR 94 VAT 18 TIN Asia/Colombo en-LK|LR LRD 231 Tax - TIN Africa/Monrovia en-LR|LS LSL 266 VAT 15 TIN Africa/Maseru en-LS|LT EUR 370 PVM 21 PVM_kodas Europe/Vilnius lt-LT
LU EUR 352 TVA 17 N°_TVA Europe/Luxembourg fr-LU|LV EUR 371 PVN 21 PVN_Nr. Europe/Riga lv-LV|LY LYD 218 Tax - Tax_ID Africa/Tripoli ar-LY|MA MAD 212 TVA 20 ICE Africa/Casablanca fr-MA
MC EUR 377 TVA 20 N°_TVA Europe/Monaco fr-MC|MD MDL 373 TVA 20 IDNO Europe/Chisinau ro-MD|ME EUR 382 PDV 21 PIB Europe/Podgorica sr-ME|MG MGA 261 TVA 20 NIF Indian/Antananarivo fr-MG
MK MKD 389 DDV 18 EDB Europe/Skopje mk-MK|ML XOF 223 TVA 18 NIF Africa/Bamako fr-ML|MM MMK 95 CT 5 TIN Asia/Yangon my-MM|MN MNT 976 VAT 10 TIN Asia/Ulaanbaatar mn-MN
MO MOP 853 Tax - Tax_ID Asia/Macau zh-MO|MR MRU 222 TVA 16 NIF Africa/Nouakchott fr-MR|MT EUR 356 VAT 18 VAT_number Europe/Malta en-MT|MU MUR 230 VAT 15 VAT_number Indian/Mauritius en-MU
MV MVR 960 GST 8 TIN Indian/Maldives en-MV|MW MWK 265 VAT 17.5 TPIN Africa/Blantyre en-MW|MX MXN 52 IVA 16 RFC America/Mexico_City es-MX|MY MYR 60 SST 8 SST_number Asia/Kuala_Lumpur en-MY
MZ MZN 258 IVA 16 NUIT Africa/Maputo pt-MZ|NA NAD 264 VAT 15 VAT_number Africa/Windhoek en-NA|NE XOF 227 TVA 19 NIF Africa/Niamey fr-NE|NG NGN 234 VAT 7.5 TIN Africa/Lagos en-NG
NI NIO 505 IVA 15 RUC America/Managua es-NI|NL EUR 31 btw 21 btw-id Europe/Amsterdam nl-NL|NO NOK 47 MVA 25 Org.nr. Europe/Oslo nb-NO|NP NPR 977 VAT 13 PAN Asia/Kathmandu en-NP
NZ NZD 64 GST 15 GST_number Pacific/Auckland en-NZ|OM OMR 968 VAT 5 VAT_number Asia/Muscat en-OM|PA PAB 507 ITBMS 7 RUC America/Panama es-PA|PE PEN 51 IGV 18 RUC America/Lima es-PE
PG PGK 675 GST 10 TIN Pacific/Port_Moresby en-PG|PH PHP 63 VAT 12 TIN Asia/Manila en-PH|PK PKR 92 GST 18 STRN Asia/Karachi en-PK|PL PLN 48 VAT 23 NIP Europe/Warsaw pl-PL
PR USD 1787 IVU - Registro America/Puerto_Rico es-PR|PS ILS 970 VAT 16 VAT_number Asia/Hebron ar-PS|PT EUR 351 IVA 23 NIF Europe/Lisbon pt-PT|PY PYG 595 IVA 10 RUC America/Asuncion es-PY
QA QAR 974 Tax - TIN Asia/Qatar en-QA|RO RON 40 TVA 21 CUI Europe/Bucharest ro-RO|RS RSD 381 PDV 20 PIB Europe/Belgrade sr-RS|RU RUB 7 НДС 22 ИНН Europe/Moscow ru-RU
RW RWF 250 VAT 18 TIN Africa/Kigali en-RW|SA SAR 966 VAT 15 VAT_number Asia/Riyadh ar-SA|SC SCR 248 VAT 15 TIN Indian/Mahe en-SC|SE SEK 46 moms 25 Momsnr. Europe/Stockholm sv-SE
SG SGD 65 GST 9 GST_number Asia/Singapore en-SG|SI EUR 386 DDV 22 ID_za_DDV Europe/Ljubljana sl-SI|SK EUR 421 DPH 23 IČ_DPH Europe/Bratislava sk-SK|SL SLE 232 GST 15 TIN Africa/Freetown en-SL
SN XOF 221 TVA 18 NINEA Africa/Dakar fr-SN|SO SOS 252 Tax - TIN Africa/Mogadishu so-SO|SR SRD 597 BTW 10 FIN America/Paramaribo nl-SR|SV USD 503 IVA 13 NIT America/El_Salvador es-SV
SZ SZL 268 VAT 15 TIN Africa/Mbabane en-SZ|TD XAF 235 TVA 18 NIF Africa/Ndjamena fr-TD|TG XOF 228 TVA 18 NIF Africa/Lome fr-TG|TH THB 66 VAT 7 Tax_ID Asia/Bangkok th-TH
TJ TJS 992 VAT 14 TIN Asia/Dushanbe tg-TJ|TN TND 216 TVA 19 Matricule_fiscal Africa/Tunis fr-TN|TR TRY 90 KDV 20 VKN Europe/Istanbul tr-TR|TT TTD 1868 VAT 12.5 VAT_number America/Port_of_Spain en-TT
TW TWD 886 VAT 5 UBN Asia/Taipei zh-TW|TZ TZS 255 VAT 18 TIN Africa/Dar_es_Salaam en-TZ|UA UAH 380 ПДВ 20 ІПН Europe/Kyiv uk-UA|UG UGX 256 VAT 18 TIN Africa/Kampala en-UG
US USD 1 Sales_tax - EIN America/New_York en-US|UY UYU 598 IVA 22 RUT America/Montevideo es-UY|UZ UZS 998 VAT 12 TIN Asia/Tashkent uz-UZ|VE VES 58 IVA 16 RIF America/Caracas es-VE
VN VND 84 VAT 10 MST Asia/Ho_Chi_Minh vi-VN|YE YER 967 GST 5 TIN Asia/Aden ar-YE|ZA ZAR 27 VAT 15 VAT_number Africa/Johannesburg en-ZA|ZM ZMW 260 VAT 16 TPIN Africa/Lusaka en-ZM
ZW USD 263 VAT 15.5 VAT_number Africa/Harare en-ZW`;

export const COUNTRIES = Object.fromEntries(RAW.trim().split(/[|\n]/).map((line) => {
  const [code, currency, dial, tax, rate, taxId, timezone, locale] = line.trim().split(' ').map((s) => s.replace(/_(?!.*\/)/g, ' '));
  // Time zone names keep their underscores.
  const tz = line.trim().split(' ')[6];
  return [code, { code, currency, dial, tax, rate: rate === '-' ? null : Number(rate), taxId, timezone: tz, locale: /^(ar|my|fa)-/.test(locale) ? `${locale}-u-nu-latn` : locale }];
}));

const names = new Map();
export function countryName(code, lang = 'en') {
  if (!names.has(lang)) { try { names.set(lang, new Intl.DisplayNames([lang], { type: 'region' })); } catch { names.set(lang, new Intl.DisplayNames(['en'], { type: 'region' })); } }
  return names.get(lang).of(code) || code;
}
/** [code, name] pairs, A to Z in the reader's language. */
export const countryList = (lang = 'en') => Object.keys(COUNTRIES).map((c) => [c, countryName(c, lang)]).sort((a, b) => a[1].localeCompare(b[1], lang));

const digitsOf = new Map();
/** Decimal places a currency uses: 2 for most, 0 for yen, 3 for the Kuwaiti dinar. */
export function currencyDigits(currency) {
  if (!digitsOf.has(currency)) digitsOf.set(currency, new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits);
  return digitsOf.get(currency);
}

const validZone = (tz) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };

/** The full region for an organisation's saved settings: { region: { country, currency?, timezone? }, company? }. */
export function regionOf(settings) {
  let s = settings;
  if (typeof s === 'string') { try { s = JSON.parse(s); } catch { s = {}; } }
  const saved = s?.region || {};
  const base = COUNTRIES[saved.country] || COUNTRIES.IN;
  const rate = Number(s?.company?.taxRate);
  return {
    ...base, country: base.code, india: base.code === 'IN',
    timezone: saved.timezone && validZone(saved.timezone) ? saved.timezone : base.timezone,
    taxRate: s?.company?.taxRate !== undefined && s.company.taxRate !== '' && Number.isFinite(rate) ? rate : base.rate ?? 0,
  };
}

export const INDIA = regionOf({});
let resolve = () => INDIA;
/** Tell this module how to find the current region. */
export const setRegionResolver = (fn) => { resolve = fn; };
export const region = () => resolve() || INDIA;

/** May this business charge tax? In India only with a GSTIN; elsewhere once it saves a tax ID or its own rate. */
export function chargesTax(company = {}, r = region()) {
  if (r.india) return !!company.gstin;
  return !!company.gstin || Number(company.taxRate) > 0;
}

const DAY = 86400000;
/** Calendar arithmetic on YYYY-MM-DD, free of time zones. */
export const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

const zoned = new Map();
const parts = (tz) => { if (!zoned.has(tz)) zoned.set(tz, new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })); return zoned.get(tz); };
/** Today's date where the business is. */
export function localDate(date = new Date(), tz = region().timezone) {
  const p = Object.fromEntries(parts(tz).formatToParts(date).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export const localHour = (date = new Date(), tz = region().timezone) => Number(parts(tz).formatToParts(date).find((x) => x.type === 'hour').value);

/** Digits for wa.me, tel: and the WhatsApp API: a local number gets this country's code. */
export function dialDigits(phone, r = region()) {
  const raw = String(phone ?? '').trim();
  let d = raw.replace(/\D/g, '');
  if (!d) return '';
  if (raw.startsWith('+')) return d;
  if (d.startsWith('00')) return d.slice(2);
  if (r.india) {
    if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
    return d.length === 10 ? `91${d}` : d;
  }
  if (d.startsWith(r.dial) && d.length >= r.dial.length + 8) return d; // already has the code
  if (r.code !== 'IT') d = d.replace(/^0+/, ''); // the trunk zero is dropped everywhere but Italy
  // Territories such as Jamaica are +1 876: a 10-digit number already carries the area code.
  if (r.dial.length === 4 && r.dial.startsWith('1') && d.length === 10) return `1${d}`;
  return `${r.dial}${d}`;
}

/* ---------- sample amounts on the website ---------- */

// Rough local size of one US dollar, used only to make sample figures look natural. Never used for billing.
const SAMPLE = { JPY: 150, KRW: 1400, IDR: 16000, VND: 26000, NGN: 1500, KES: 130, PHP: 58, THB: 34, MXN: 18, BRL: 5.5, ZAR: 18, TRY: 42, RUB: 90, AED: 4, SAR: 4, QAR: 4, EGP: 50, PKR: 280, BDT: 120, LKR: 300, NPR: 140, COP: 4000, CLP: 950, ARS: 1400, HUF: 360, CZK: 23, SEK: 10, NOK: 10, DKK: 7, PLN: 4, MYR: 4, TZS: 2500, UGX: 3600, UAH: 42, GHS: 11, MAD: 10, TWD: 32, HKD: 8, CNY: 7, INR: 20 };
const nice = (v) => { const step = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / step) * step; };
/** Rewrites "₹4,800" in sample text as a believable amount in another currency. */
export function sampleText(text, r = region()) {
  if (r.india || !text) return text;
  const swap = (n) => formatMoney(nice((n / 20) * (SAMPLE[r.currency] || 1)), r, true);
  return String(text).replace('GST return filing', 'Sales tax return')
    .replace(/₹([\d,]+(?:\.\d+)?)\s*lakh/g, (_, n) => swap(Number(n.replace(/,/g, '')) * 100000))
    .replace(/₹([\d,]+(?:\.\d+)?)/g, (_, n) => swap(Number(n.replace(/,/g, ''))));
}

const formats = new Map();
/** An amount in the region's currency. `whole` drops the decimals. */
export function formatMoney(v, r = region(), whole = false) {
  const n = Number.isFinite(Number(v)) ? Number(v) : 0;
  const digits = whole ? 0 : currencyDigits(r.currency);
  const key = `${r.locale}|${r.currency}|${digits}`;
  if (!formats.has(key)) formats.set(key, new Intl.NumberFormat(r.locale, { style: 'currency', currency: r.currency, minimumFractionDigits: 0, maximumFractionDigits: digits }));
  const f = formats.get(key);
  // 12.5 reads better as 12.50; whole amounts stay short.
  return Number.isInteger(n) || !digits ? f.format(n) : new Intl.NumberFormat(r.locale, { style: 'currency', currency: r.currency }).format(n);
}
/** The bare symbol: ₹, $, €, AED. */
export function currencySymbol(r = region()) {
  return new Intl.NumberFormat(r.locale, { style: 'currency', currency: r.currency }).formatToParts(0).find((p) => p.type === 'currency').value;
}

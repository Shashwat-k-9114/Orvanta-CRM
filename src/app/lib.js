import { createContext, useContext, useCallback, useEffect, useState } from 'react';
import { todayLocal, cash } from '../../shared/money.js';
import { dialDigits, region, regionOf, setRegionResolver } from '../../shared/region.js';
import { __t, getLang } from '../i18n/index.js';
import { buildSchema, can as allows } from '../../shared/schema.js';

let here = regionOf({});
/** Amounts and dates in the app follow the business, not the website visitor. */
export const appRegion = () => setRegionResolver(() => here);
appRegion();
/** The signed-in business's country, currency and time zone, used by every amount and date on screen. */
export const setRegion = (settings) => { here = regionOf(settings); };

// Filled with this organisation's industry schema after sign-in.
export const RESOURCES = {};

/** Builds this edition's sections with every heading in the reader's language. */
export function loadSchema(org) {
  setRegion({ region: org.region, company: org.company });
  for (const key of Object.keys(RESOURCES)) delete RESOURCES[key];
  const source = buildSchema(org.industry, { stock: org.modules?.stock, region: region() });
  for (const [key, def] of Object.entries(source)) {
    RESOURCES[key] = {
      ...def, label: __t(def.label), one: __t(def.one),
      fields: def.fields.map((f) => ({ ...f, english: f.label, label: __t(f.label), ...(f.help && { help: __t(f.help) }), ...(f.columns && { columns: f.columns.map((c) => ({ ...c, label: __t(c.label) })) }) })),
      ...(def.doc && { doc: { ...def.doc, title: __t(def.doc.title), footer: __t(def.doc.footer), ...(def.doc.sign && { sign: __t(def.doc.sign) }) } }),
    };
  }
}
export const can = (role, resource, action) => allows(RESOURCES, role, resource, action);

export const AdminCtx = createContext(null);
export const useAdmin = () => useContext(AdminCtx);

export async function api(path, { method = 'GET', body, form } = {}) {
  let res;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: form || (body ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new Error('No connection. Check your internet and try again.');
  }
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (res.status === 401 && !path.startsWith('auth/')) window.dispatchEvent(new Event('ka-signed-out'));
  if (!res.ok || data === null) throw new Error(data?.error || 'The server is not reachable. Is the API running?');
  return data;
}

/** Loads an endpoint; `reload` refetches. */
export function useLoad(path) {
  const [state, setState] = useState({ data: null, error: '', loading: !!path });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return undefined;
    let live = true;
    setState((s) => ({ ...s, loading: true, error: '' }));
    api(path)
      .then((data) => live && setState({ data, error: '', loading: false }))
      .catch((e) => live && setState({ data: null, error: e.message, loading: false }));
    return () => { live = false; };
  }, [path, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

const ACRONYMS = { upi: 'UPI', gst: 'GST', tds: 'TDS', itr: 'ITR', roc: 'ROC', ota: 'OTA', 'pre-auth': 'Pre-auth', 'opd-booked': 'OPD booked', sms: 'SMS' };
/** A stored choice such as "in-progress" as words, in the reader's language. */
export const label = (v) => __t(ACRONYMS[v] || String(v || '').replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase()));
/** Month and day names follow the reader's language; the order of day and month follows the country. */
const dateLocale = () => { const area = region().country; return `${getLang()}-${area}${getLang() === 'ar' ? '-u-nu-latn' : ''}`; };
export const showDate = (v, options) => new Date(`${String(v).slice(0, 10)}T00:00:00`).toLocaleDateString(dateLocale(), options);
export const showTime = (v) => new Date(v).toLocaleString(dateLocale(), { dateStyle: 'medium', timeStyle: 'short', timeZone: region().timezone });
export const day = (v) => (v ? showDate(v, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const today = () => todayLocal();
export { cash };

export const recordTitle = (type, r) => (r ? r[RESOURCES[type].title] || r.number || '(untitled)' : '');

/** Digits for wa.me and tel: links, with this country's code added to local numbers. */
export const phoneDigits = (phone) => dialDigits(phone);
export { region };

export const fill = (text, vars) => String(text || '').replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? '').toString());

export function toCsv(rows, columns) {
  const cell = (v) => {
    let s = v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheets executing user text as a formula
    return `"${s.replace(/"/g, '""')}"`;
  };
  return [columns.map((c) => cell(c.label)).join(','), ...rows.map((r) => columns.map((c) => cell(r[c.name])).join(','))].join('\r\n');
}

export function downloadBlob(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function download(name, text, type = 'text/csv') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿', text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export const BUILTIN_TEMPLATES = [
  { id: 'b1', channel: 'whatsapp', name: 'First reply', body: 'Hi {name}, this is {me} from {business}. Thanks for your enquiry. When is a good time to talk?' },
  { id: 'b2', channel: 'whatsapp', name: 'Share document', body: 'Hi {name}, here it is: {link}\n{me}, {business}' },
  { id: 'b3', channel: 'whatsapp', name: 'Payment reminder', body: 'Hi {name}, a gentle reminder that {amount} is due. {me}, {business}' },
  { id: 'b4', channel: 'email', name: 'Share document', subject: 'From {business}', body: 'Hi {name},\n\nPlease find it here: {link}\n\nWarm regards,\n{me}\n{business}' },
  { id: 'b5', channel: 'sms', name: 'Callback', body: 'Hi {name}, {me} from {business} tried to reach you. When can we call back?' },
];

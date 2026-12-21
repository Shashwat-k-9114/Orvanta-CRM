import { createContext, useContext, useCallback, useEffect, useState } from 'react';
import { todayIST, inr } from '../../shared/money.js';
import { can as allows } from '../../shared/schema.js';

// Filled with this organisation's industry schema after sign-in.
export const RESOURCES = {};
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

export const label = (v) => String(v || '').replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
export const day = (v) => (v ? new Date(`${String(v).slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' }) : '');
export const today = () => todayIST();
export { inr };

export const recordTitle = (type, r) => (r ? r[RESOURCES[type].title] || r.number || '(untitled)' : '');

export function phoneDigits(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d.length === 10 ? `91${d}` : d;
}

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

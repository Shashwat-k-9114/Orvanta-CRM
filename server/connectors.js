// Connections to outside services, per business: WhatsApp Business (Cloud API) and IndiaMART leads.
// Each one stays off until the business enters its own keys in Settings → Connections.
// Also here: the daily jobs that use them, and recurring invoices.
import { todayLocal } from '../shared/money.js';
import { addDays, chargesTax, dialDigits, region } from '../shared/region.js';
import { MANAGERS } from '../shared/schema.js';
import { json, fail, readJson, now } from './util.js';
import { store, audit } from './store.js';
import { icalImport } from './ical.js';

const http = (env) => env.fetch || fetch;
const GRAPH = 'https://graph.facebook.com/v21.0';
const text = (v, n = 300) => String(v ?? '').trim().slice(0, n);
const settingsOf = (org) => (typeof org.settings === 'string' ? JSON.parse(org.settings || '{}') : org.settings || {});
export const connectorsOf = (org) => settingsOf(org).connectors || {};
const mask = (s) => (s ? `••••${String(s).slice(-4)}` : '');

/** A phone number in the form WhatsApp expects: country code and number, digits only. */
export function waNumber(phone) {
  const d = dialDigits(phone);
  return d.length >= 11 - (region().india ? 0 : 3) && d.length <= 15 ? d : '';
}

export const whatsappOn = (org) => { const w = connectorsOf(org).whatsapp; return !!(w?.phoneNumberId && w?.token && w?.template); };

/**
 * Sends one message through the business's own WhatsApp Business account.
 * Messages a business starts must use a template Meta has approved; ours has one body variable, {{1}},
 * which carries the whole text. Returns the WhatsApp message id.
 */
export async function whatsappSend(env, org, { to, body }) {
  const w = connectorsOf(org).whatsapp;
  if (!whatsappOn(org)) fail(400, 'WhatsApp Business is not connected. Add it in Settings → Connections.');
  const number = waNumber(to);
  if (!number) fail(400, 'That phone number does not look right');
  const res = await http(env)(`${GRAPH}/${encodeURIComponent(w.phoneNumberId)}/messages`, {
    method: 'POST',
    headers: { authorization: `Bearer ${w.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to: number, type: 'template',
      template: { name: w.template, language: { code: w.language || 'en' }, components: [{ type: 'body', parameters: [{ type: 'text', text: text(body, 1000) }] }] },
    }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) fail(502, `WhatsApp refused the message: ${out?.error?.message || res.status}`);
  return out?.messages?.[0]?.id || null;
}

/* ---------------- IndiaMART ---------------- */

// IndiaMART's Pull API takes IST times as DD-MM-YYYYHH:MM:SS and gives at most 7 days per call.
const imTime = (d) => {
  const ist = new Date(d.getTime() + 5.5 * 3600000);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(ist.getUTCDate())}-${p(ist.getUTCMonth() + 1)}-${ist.getUTCFullYear()}${p(ist.getUTCHours())}:${p(ist.getUTCMinutes())}:${p(ist.getUTCSeconds())}`;
};

/** Fetches IndiaMART enquiries from the last `hours` and adds each new one as a lead. Returns how many were added. */
export async function indiamartPull(env, db, org, hours = 24) {
  const key = connectorsOf(org).indiamart?.key;
  if (!key) fail(400, 'IndiaMART is not connected. Add your Pull API key in Settings → Connections.');
  const end = new Date();
  const start = new Date(end.getTime() - Math.min(hours, 7 * 24) * 3600000);
  const url = `https://mapi.indiamart.com/wservce/crm/crmListing/v2/?glusr_crm_key=${encodeURIComponent(key)}&start_time=${imTime(start)}&end_time=${imTime(end)}`;
  const res = await http(env)(url);
  const body = await res.json().catch(() => ({}));
  if (Number(body.CODE) !== 200) {
    if (Number(body.CODE) === 204 || /no lead/i.test(body.MESSAGE || '')) return 0;
    fail(502, `IndiaMART: ${body.MESSAGE || `error ${body.CODE || res.status}`}`);
  }
  const api = store(db, org);
  const seen = new Set((await api.list('leads')).map((l) => l.sourceRef).filter(Boolean));
  let added = 0;
  for (const q of body.RESPONSE || []) {
    const ref = `indiamart:${q.UNIQUE_QUERY_ID}`;
    if (!q.UNIQUE_QUERY_ID || seen.has(ref)) continue;
    seen.add(ref);
    const lead = {
      name: text(q.SENDER_NAME || q.SENDER_COMPANY || 'IndiaMART buyer', 120), phone: text(q.SENDER_MOBILE, 20).replace(/^\+91-?/, ''), email: text(q.SENDER_EMAIL, 120),
      company: text(q.SENDER_COMPANY, 120), interest: text(q.QUERY_PRODUCT_NAME || q.SUBJECT, 200), source: 'marketplace',
      message: text([q.SUBJECT, q.QUERY_MESSAGE, q.SENDER_CITY && `City: ${q.SENDER_CITY}`].filter(Boolean).join('\n'), 2000),
      stage: api.schema.leads.fields.find((f) => f.name === 'stage').options[0], priority: 'hot', nextFollowUp: todayLocal(), sourceRef: ref,
    };
    await api.create('leads', lead, null);
    added += 1;
  }
  return added;
}

/* ---------------- recurring invoices ---------------- */

const addMonths = (date, n) => {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
};
const STEP = { monthly: 1, quarterly: 3, 'half-yearly': 6, yearly: 12 };

/** Raises the invoices that active contracts owe today or earlier, and moves each contract's next date on. */
export async function runRecurring(db, org, today = todayLocal()) {
  const api = store(db, org);
  if (!api.schema.contracts) return 0;
  let raised = 0;
  for (const c of await api.list('contracts')) {
    let next = c.nextInvoice;
    let guard = 0;
    while (c.status === 'active' && next && next <= today && (!c.ends || next <= c.ends) && guard++ < 24) {
      await api.create('invoices', {
        docType: 'invoice', customerId: c.customerId, date: next, dueDate: new Date(Date.parse(next) + (Number(c.payInDays) || 7) * 86400000).toISOString().slice(0, 10),
        status: 'issued', items: (c.items || []).map((i) => ({ desc: i.desc, hsn: i.hsn || '', qty: Number(i.qty) || 1, price: Number(i.price) || 0 })),
        gstRate: chargesTax(settingsOf(org).company) ? c.gstRate ?? region().taxRate : 0, supplyType: c.supplyType || 'intra', discountType: 'amount', discount: 0, notes: `${c.title} · ${c.frequency} billing`,
      }, null);
      next = addMonths(next, STEP[c.frequency] || 1);
      raised += 1;
    }
    if (next !== c.nextInvoice) await api.update('contracts', c.id, { nextInvoice: next, lastInvoiced: today }, null, 'recurring');
  }
  return raised;
}

/* ---------------- automatic reminders ---------------- */

/** Sends tomorrow's appointment reminders on WhatsApp for businesses that switched it on. Returns how many went. */
export async function sendReminders(env, db, org, today = todayLocal()) {
  const w = connectorsOf(org).whatsapp;
  if (!whatsappOn(org) || !w.autoRemind) return 0;
  const api = store(db, org);
  const tomorrow = addDays(today, 1);
  const people = await api.list('customers');
  let sent = 0;
  for (const [type, def] of Object.entries(api.schema)) {
    if (!def.clash || def.clash.weekly) continue;
    for (const r of await api.list(type)) {
      if (r[def.clash.date] !== tomorrow || ['cancelled', 'no-show', 'done'].includes(r.status) || r.remindedOn === today) continue;
      const c = people.find((p) => p.id === r.customerId);
      const phone = c?.phone || r.phone;
      if (!phone) continue;
      const who = (c?.name || r.name || '').split(' ')[0] || 'there';
      const at = def.clash.start ? ` at ${r[def.clash.start]}` : '';
      try {
        await whatsappSend(env, org, { to: phone, body: `Hi ${who}, a reminder from ${org.name}: your ${def.one.toLowerCase()} is tomorrow${at}. Reply to confirm or reschedule.` });
        await api.update(type, r.id, { remindedOn: today }, null, 'reminder');
        sent += 1;
      } catch (e) { console.error('[reminders]', org.id, e.message); }
    }
  }
  return sent;
}

/** Everything the daily job does per business that does not need email. */
export async function dailyConnectors(env, db, org) {
  const out = { invoices: 0, leads: 0, reminders: 0, otaBookings: 0 };
  try { out.otaBookings = await icalImport(env, db, org); } catch (e) { console.error('[ical]', org.id, e.message); }
  try { out.invoices = await runRecurring(db, org); } catch (e) { console.error('[recurring]', org.id, e.message); }
  if (region().india && connectorsOf(org).indiamart?.key) { try { out.leads = await indiamartPull(env, db, org, 26); } catch (e) { console.error('[indiamart]', org.id, e.message); } }
  try { out.reminders = await sendReminders(env, db, org); } catch (e) { console.error('[reminders]', org.id, e.message); }
  return out;
}

/* ---------------- routes ---------------- */

const status = (org) => {
  const c = connectorsOf(org);
  return {
    whatsapp: { connected: whatsappOn(org), phoneNumberId: c.whatsapp?.phoneNumberId || '', token: mask(c.whatsapp?.token), template: c.whatsapp?.template || '', language: c.whatsapp?.language || 'en', autoRemind: !!c.whatsapp?.autoRemind },
    indiamart: { connected: !!c.indiamart?.key, key: mask(c.indiamart?.key), lastPull: c.indiamart?.lastPull || null },
  };
};

export async function connectorRoutes(request, env, { user, org }, action, sub) {
  const db = env.db;
  if (!action && request.method === 'GET') {
    if (!MANAGERS.includes(user.role)) fail(403, 'Only an owner or manager can see connections');
    return json(status(org));
  }
  if (!action && request.method === 'PUT') {
    if (user.role !== 'owner') fail(403, 'Only the owner can change connections');
    const body = await readJson(request, 8000);
    const settings = settingsOf(org);
    const c = { ...(settings.connectors || {}) };
    if (body.whatsapp) {
      const w = body.whatsapp;
      if (w.disconnect) delete c.whatsapp;
      else {
        const prev = c.whatsapp || {};
        const phoneNumberId = text(w.phoneNumberId ?? prev.phoneNumberId, 40);
        if (phoneNumberId && !/^\d{6,20}$/.test(phoneNumberId)) fail(400, 'The phone number ID is the long number Meta shows under WhatsApp → API setup');
        const template = text(w.template ?? prev.template, 120);
        if (template && !/^[a-z0-9_]+$/.test(template)) fail(400, 'Template names use lower-case letters, digits and _');
        c.whatsapp = { phoneNumberId, template, token: w.token && !String(w.token).startsWith('••') ? text(w.token, 600) : prev.token, language: text(w.language ?? prev.language ?? 'en', 10) || 'en', autoRemind: Boolean(w.autoRemind ?? prev.autoRemind) };
      }
    }
    if (body.indiamart) {
      if (body.indiamart.disconnect) delete c.indiamart;
      else if (body.indiamart.key && !String(body.indiamart.key).startsWith('••')) c.indiamart = { ...(c.indiamart || {}), key: text(body.indiamart.key, 200) };
    }
    settings.connectors = c;
    await db.run('UPDATE orgs SET settings = ? WHERE id = ?', JSON.stringify(settings), org.id);
    await audit(db, org.id, user, 'update', 'organisation', org.id, 'connections');
    return json(status({ ...org, settings }));
  }
  if (action === 'whatsapp' && sub === 'send' && request.method === 'POST') {
    const body = await readJson(request, 4000);
    const id = await whatsappSend(env, org, { to: body.to, body: body.text });
    const api = store(db, org);
    if (api.schema.activities) {
      await api.create('activities', { kind: 'whatsapp', summary: text(body.text, 500), customerId: body.customerId || undefined, leadId: body.leadId || undefined }, user).catch(() => null);
    }
    return json({ ok: true, id });
  }
  if (action === 'ical' && sub === 'pull' && request.method === 'POST') {
    if (!MANAGERS.includes(user.role)) fail(403, 'Only an owner or manager can sync calendars');
    return json({ ok: true, added: await icalImport(env, db, org) });
  }
  if (action === 'indiamart' && sub === 'pull' && request.method === 'POST') {
    if (!MANAGERS.includes(user.role)) fail(403, 'Only an owner or manager can fetch leads');
    const added = await indiamartPull(env, db, org, 7 * 24);
    const settings = settingsOf(org);
    settings.connectors = { ...settings.connectors, indiamart: { ...settings.connectors.indiamart, lastPull: now() } };
    await db.run('UPDATE orgs SET settings = ? WHERE id = ?', JSON.stringify(settings), org.id);
    return json({ ok: true, added });
  }
  fail(404, 'Not found');
}

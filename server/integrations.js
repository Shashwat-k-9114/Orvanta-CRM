// Razorpay (subscription payments) and Resend (email). Both are optional: without keys the app
// falls back to UPI-with-reference payments and to support-led password resets, exactly as before.
import { todayLocal } from '../shared/money.js';
import { addDays, formatMoney, localHour, region } from '../shared/region.js';
import { useRegion } from './region.js';
import { quotePrice, entitlement, PAID_PLANS } from '../shared/pricing.js';
import { json, fail, now, readJson, randomToken, sha256, hashPassword, rateLimit } from './util.js';
import { audit, loadPricing } from './store.js';
import { dailyConnectors } from './connectors.js';

const http = (env) => env.fetch || fetch;
const hexOf = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const site = (env) => (env.SITE_URL || 'https://knightarc.vercel.app').replace(/\/$/, '');

/* ---------------- email ---------------- */

export const emailOn = (env) => !!(env.RESEND_API_KEY && env.EMAIL_FROM);

/** Sends a plain-text email. Returns false (and sends nothing) when email is not configured. */
export async function sendEmail(env, { to, subject, text }) {
  if (!emailOn(env) || !to) return false;
  const res = await http(env)('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text }),
  });
  if (!res.ok) console.error('[email] failed', res.status, await res.text().catch(() => ''));
  return res.ok;
}

/** Forgot password: email a one-hour link. Always answers the same, so it does not reveal who has an account. */
export async function forgotPassword(request, env) {
  const { email } = await readJson(request, 2000);
  const address = String(email || '').trim().toLowerCase();
  await rateLimit(env.db, `forgot:${request.headers.get('x-client-ip') || 'local'}`, 5, 3600);
  await rateLimit(env.db, `forgot:${address}`, 3, 3600);
  const user = address && await env.db.one('SELECT * FROM users WHERE email = ? AND active = 1', address);
  if (user && emailOn(env)) {
    const token = randomToken();
    await env.db.run('INSERT INTO resets (token_hash, user_id, expires_at) VALUES (?,?,?)', await sha256(token), user.id, Math.floor(Date.now() / 1000) + 3600);
    await sendEmail(env, {
      to: user.email,
      subject: 'Reset your KnightArc password',
      text: `Hi ${user.name},\n\nUse this link within an hour to choose a new password:\n${site(env)}/reset?token=${token}\n\nIf you did not ask for this, ignore this email; your password stays the same.\n\nKnightArc`,
    });
  }
  return json({ ok: true, email: emailOn(env) });
}

export async function resetPassword(request, env) {
  const { token, password } = await readJson(request, 2000);
  if (typeof password !== 'string' || password.length < 10 || password.length > 200) fail(400, 'Password must be at least 10 characters');
  const row = /^[a-f0-9]{64}$/.test(String(token)) && await env.db.one('SELECT * FROM resets WHERE token_hash = ? AND expires_at > ?', await sha256(token), Math.floor(Date.now() / 1000));
  if (!row) fail(400, 'This reset link has expired or was already used. Ask for a new one.');
  await env.db.run('DELETE FROM resets WHERE user_id = ?', row.user_id);
  await env.db.run('UPDATE users SET pass = ? WHERE id = ?', await hashPassword(password), row.user_id);
  await env.db.run('DELETE FROM sessions WHERE user_id = ?', row.user_id);
  const user = await env.db.one('SELECT * FROM users WHERE id = ?', row.user_id);
  await audit(env.db, user.org_id, user, 'update', 'users', user.id, 'Password reset by email');
  return json({ ok: true });
}

/* ---------------- Razorpay ---------------- */

export const razorpayOn = (env) => !!(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);

/** A Razorpay payment link for a plan request. The amount is worked out here, never taken from the browser. */
export async function paymentLink(env, org, owner, request) {
  if (!razorpayOn(env)) return null;
  const res = await http(env)('https://api.razorpay.com/v1/payment_links', {
    method: 'POST',
    headers: { authorization: `Basic ${btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`)}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      amount: Math.round(request.amount * 100), currency: 'INR', accept_partial: false,
      description: `KnightArc ${request.plan}, ${request.seats} users${request.extraStorageGb ? ` + ${request.extraStorageGb} GB` : ''}, billed ${request.cycle}`,
      reference_id: `${org.id.slice(0, 8)}-${Date.now()}`,
      customer: { name: owner.name, email: owner.email },
      notify: { email: true, sms: false }, reminder_enable: true,
      notes: { orgId: org.id, plan: request.plan, seats: String(request.seats), cycle: request.cycle, extraStorageGb: String(request.extraStorageGb || 0), coupon: request.coupon || '' },
      callback_url: `${site(env)}/app/billing?paid=1`, callback_method: 'get',
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) { console.error('[razorpay] link failed', res.status, body); fail(502, 'The payment page could not be created. Try again, or pay by UPI below.'); }
  return { id: body.id, url: body.short_url };
}

/** Constant-time check of Razorpay's webhook signature: HMAC-SHA256 of the raw body. */
export async function verifyWebhook(secret, raw, signature) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expected = hexOf(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)));
  const got = String(signature || '');
  if (got.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i += 1) diff |= got.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

const addMonths = (date, n) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };

/**
 * Razorpay calls this when a payment link is paid. It checks the signature, the amount against our own price,
 * and that the payment is new, then extends the subscription and raises our invoice.
 */
export async function razorpayWebhook(request, env, { raiseInvoice, platformOrg }) {
  if (!env.RAZORPAY_WEBHOOK_SECRET) fail(404, 'Not found');
  const raw = await request.text();
  if (raw.length > 100000 || !(await verifyWebhook(env.RAZORPAY_WEBHOOK_SECRET, raw, request.headers.get('x-razorpay-signature')))) fail(401, 'Bad signature');
  const event = JSON.parse(raw);
  if (event.event !== 'payment_link.paid') return json({ ignored: event.event });
  const link = event.payload?.payment_link?.entity || {};
  const payment = event.payload?.payment?.entity || {};
  const n = link.notes || {};
  const db = env.db;
  if (await db.one("SELECT 1 AS x FROM settings WHERE key = ?", `paid:${link.id}`)) return json({ duplicate: true });
  const org = await db.one('SELECT * FROM orgs WHERE id = ? AND is_platform = 0', n.orgId);
  if (!org || !PAID_PLANS.includes(n.plan)) fail(400, 'Unknown account or plan');
  const pricing = await loadPricing(db);
  const seats = Math.min(pricing.plans[n.plan].maxUsers, Math.max(1, Number(n.seats) || 1));
  const cycle = n.cycle === 'monthly' ? 'monthly' : 'annual';
  const settings = JSON.parse(org.settings);
  const us = await platformOrg(db);
  const ours = JSON.parse(us?.settings || '{}').company || {};
  const { gstState } = await import('../shared/taxids.js');
  const quote = quotePrice(pricing, { plan: n.plan, seats, cycle, extraStorageGb: Number(n.extraStorageGb) || 0, coupon: n.coupon,
    gst: { registered: !!ours.gstin, sellerState: gstState(ours.gstin) || ours.state, buyerState: gstState(settings.company?.gstin) || settings.company?.state } });
  const paid = (Number(link.amount_paid ?? payment.amount) || 0) / 100;
  if (paid + 1 < quote.total) fail(400, `Paid ₹${paid}, expected ₹${quote.total}`);
  const from = org.paid_until && org.paid_until >= todayLocal() ? org.paid_until : todayLocal();
  const next = { ...org, plan: n.plan, seats, cycle, currency: 'inr', storage_addons: Number(n.extraStorageGb) || 0, paid_until: addMonths(from, cycle === 'annual' ? 12 : 1), settings: { ...settings } };
  delete next.settings.planRequest;
  await db.run('INSERT INTO settings (key, data) VALUES (?, ?)', `paid:${link.id}`, JSON.stringify({ org: org.id, payment: payment.id, amount: paid, at: now() }));
  await db.run('UPDATE orgs SET plan = ?, seats = ?, storage_addons = ?, cycle = ?, currency = ?, paid_until = ?, settings = ? WHERE id = ?',
    next.plan, next.seats, next.storage_addons, next.cycle, next.currency, next.paid_until, JSON.stringify(next.settings), org.id);
  await audit(db, org.id, { name: 'Razorpay' }, 'update', 'subscription', org.id, `Paid ₹${paid} (${payment.id || link.id}), active until ${next.paid_until}`);
  const invoice = us ? await raiseInvoice(db, us, { name: 'Razorpay' }, pricing, org, next) : null;
  return json({ ok: true, paidUntil: next.paid_until, invoice });
}

/* ---------------- daily jobs ---------------- */

const MORNING = 8;

/** One run per business per day, even if the scheduler calls twice. */
async function claimDay(db, org, today) {
  const row = await db.one('INSERT INTO locks (key, expires) VALUES (?, ?) ON CONFLICT(key) DO NOTHING RETURNING key', `daily:${org.id}:${today}`, Date.now() + 3 * 86400000);
  return !!row;
}

/** Erases a workspace whose owner asked for deletion and whose 30-day wait is over. */
export async function purgeOrg(env, org) {
  const { db } = env;
  for (const f of await db.all('SELECT key FROM files WHERE org_id = ?', org.id)) await env.files?.delete(org.id, f.key);
  for (const t of ['sessions', 'resets', 'verifications']) await db.run(`DELETE FROM ${t} WHERE user_id IN (SELECT id FROM users WHERE org_id = ?)`, org.id);
  for (const t of ['records', 'audit', 'counters', 'moves', 'files', 'users']) await db.run(`DELETE FROM ${t} WHERE org_id = ?`, org.id);
  await db.run('DELETE FROM orgs WHERE id = ? AND is_platform = 0', org.id);
}

/**
 * The morning job: trial reminders, recurring invoices, and the email of moves for Growth and Business.
 * Vercel Cron calls cron/hourly every hour and each business is served at 8 in the morning where it is.
 * cron/daily runs every business at once, for testing or a manual catch-up.
 */
export async function dailyJob(request, env, buildMoves, { hourly = false } = {}) {
  if (!env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${env.CRON_SECRET}`) fail(401, 'Not allowed');
  // Move a batch of older files from the database into R2 (no-op until R2 is configured).
  let storage = null;
  try { storage = await env.files?.moveToR2?.(200); } catch (e) { console.error('[cron] R2 move failed', e.message); }
  const db = env.db;
  const pricing = await loadPricing(db);
  await db.run('DELETE FROM locks WHERE expires < ?', Date.now() - 86400000);
  let sent = 0;
  const work = { invoices: 0, leads: 0, reminders: 0, otaBookings: 0, erased: 0, failed: 0 };
  for (const org of await db.all('SELECT * FROM orgs WHERE is_platform = 0 AND suspended = 0')) {
    // One business with a problem must not stop everyone after it.
    try {
      useRegion(org);
      const today = todayLocal();
      if (hourly && (localHour() !== MORNING || !(await claimDay(db, org, today)))) continue;
      const inDays = (n) => addDays(today, n);
      const { deleteOn } = JSON.parse(org.settings);
      if (deleteOn && deleteOn <= today) { await purgeOrg(env, org); work.erased += 1; continue; }
      if (!entitlement(org, pricing, today).readOnly) {
        const done = await dailyConnectors(env, db, org);
        for (const k of Object.keys(done)) work[k] += done[k];
      }
      if (!emailOn(env)) continue;
      const owner = await db.one("SELECT * FROM users WHERE org_id = ? AND role = 'owner' AND active = 1 ORDER BY created_at LIMIT 1", org.id);
      if (!owner) continue;
      const e = entitlement(org, pricing, today);
      if (e.state === 'trial' && [inDays(3), today].includes(org.trial_ends)) {
        sent += await sendEmail(env, { to: owner.email, subject: org.trial_ends === today ? 'Your KnightArc trial ends today' : 'Your KnightArc trial ends in 3 days',
          text: `Hi ${owner.name},\n\nYour free trial for ${org.name} ends on ${org.trial_ends}. Choose a plan to keep working; your data stays safe either way.\n${site(env)}/app/billing\n\nKnightArc` }) ? 1 : 0;
      }
      if (e.features.includes('reminders')) {
        const { items, atStake } = await buildMoves(db, { user: { id: owner.id, name: owner.name, role: 'owner' }, org });
        if (!items.length) continue;
        const lines = items.slice(0, 8).map((m, i) => `${i + 1}. ${m.title} (${m.why})`).join('\n');
        sent += await sendEmail(env, { to: owner.email, subject: `${org.name}: ${items.length} moves today${atStake ? `, ${formatMoney(atStake, region(), true)} to collect` : ''}`,
          text: `Good morning ${owner.name.split(' ')[0]},\n\n${lines}\n\nOpen Today to send the messages: ${site(env)}/app\n\nKnightArc` }) ? 1 : 0;
      }
    } catch (e) { work.failed += 1; console.error('[cron] business failed', org.id, e.message); }
  }
  return json({ ok: true, sent, storage, ...work, ...(emailOn(env) ? {} : { email: 'not configured' }) });
}

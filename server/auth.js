import { ROLES, MANAGERS } from '../shared/schema.js';
import { INDUSTRIES } from '../shared/industries.js';
import { entitlement, READ_ONLY_MESSAGE } from '../shared/pricing.js';
import { json, fail, now, uid, randomToken, sha256, hashPassword, verifyPassword, safeEqual, rateLimit, readJson } from './util.js';
import { audit, loadPricing, store } from './store.js';
import { todayLocal } from '../shared/money.js';
import { addDays, COUNTRIES, localDate, regionOf } from '../shared/region.js';
import { newSecret, checkTotp, otpauthUrl } from './totp.js';
import { emailOn, sendEmail } from './integrations.js';

const TTL = 60 * 60 * 24 * 14;
const COOKIE = 'orv_session';
const mfaOf = (u) => { try { return JSON.parse(u.mfa || '{}'); } catch { return {}; } };
const pub = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role, active: !!u.active, twoFactor: !!mfaOf(u).on, emailVerified: !!u.verified_at });

/** A second-step code: the authenticator's 6 digits (each step used once) or an unused recovery code. */
async function secondStep(db, user, code) {
  const mfa = mfaOf(user);
  const step = await checkTotp(mfa.secret, code);
  if (step !== null && step > (mfa.lastStep || 0)) {
    await db.run('UPDATE users SET mfa = ? WHERE id = ?', JSON.stringify({ ...mfa, lastStep: step }), user.id);
    return true;
  }
  const hashed = await sha256(String(code || '').trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
  if ((mfa.recovery || []).includes(hashed)) {
    await db.run('UPDATE users SET mfa = ? WHERE id = ?', JSON.stringify({ ...mfa, recovery: mfa.recovery.filter((h) => h !== hashed) }), user.id);
    await audit(db, user.org_id, user, 'login', 'users', user.id, 'Signed in with a recovery code');
    return true;
  }
  return false;
}
export const ip = (request) => request.headers.get('x-client-ip') || 'local';

const cookie = (request, value, maxAge) => {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
};
const readToken = (request) => (request.headers.get('cookie') || '').match(new RegExp(`(?:^|; )${COOKIE}=([a-f0-9]{64})`))?.[1];

/** Returns { user, org } for a valid session. */
export async function session(request, db) {
  const token = readToken(request);
  if (!token) return null;
  const user = await db.one('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1', await sha256(token), Math.floor(Date.now() / 1000));
  if (!user) return null;
  const org = await db.one('SELECT * FROM orgs WHERE id = ?', user.org_id);
  return org ? { user: pub(user), org } : null;
}

/**
 * Which users may sign in: the owner first, then the earliest-added staff, up to the plan's seats.
 * After a downgrade the newest extra accounts are locked out until seats are added or someone is deactivated.
 * A read-only (unpaid) account lets only the owner in, to export or pay.
 */
export async function seatHolders(db, org) {
  const e = entitlement(org, await loadPricing(db));
  const rows = await db.all("SELECT id FROM users WHERE org_id = ? AND active = 1 ORDER BY CASE WHEN role = 'owner' THEN 0 ELSE 1 END, created_at", org.id);
  return new Set(rows.slice(0, Math.max(1, e.readOnly ? 1 : e.seats)).map((r) => r.id));
}

async function startSession(request, db, user) {
  const token = randomToken();
  const t = Math.floor(Date.now() / 1000);
  await db.run('DELETE FROM sessions WHERE expires_at <= ?', t);
  await db.run('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)', await sha256(token), user.id, t + TTL);
  await db.run('UPDATE users SET last_login = ? WHERE id = ?', now(), user.id);
  return json({ user: pub(user) }, 200, { 'set-cookie': cookie(request, token, TTL) });
}

const checkPassword = (p) => {
  if (typeof p !== 'string' || p.length < 10 || p.length > 200) fail(400, 'Password must be at least 10 characters');
};
const cleanEmail = (e) => {
  const v = String(e || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) fail(400, 'Enter a valid email');
  return v;
};

async function prepareUser(db, { email, name, role, password }) {
  const user = { id: uid(), email: cleanEmail(email), name: String(name || '').trim().slice(0, 100), role, active: 1 };
  if (!user.name) fail(400, 'Name is required');
  if (!ROLES.includes(role)) fail(400, 'Unknown role');
  checkPassword(password);
  if (await db.one('SELECT 1 AS x FROM users WHERE email = ?', user.email)) fail(409, 'That email already has an account');
  user.pass = await hashPassword(password);
  return user;
}
const saveUser = (db, orgId, u) => db.run('INSERT INTO users (id, org_id, email, name, role, pass, active, created_at) VALUES (?,?,?,?,?,?,1,?)', u.id, orgId, u.email, u.name, u.role, u.pass, now());

async function createOrg(db, { company, industry, country = 'IN', timezone, platform = false, trialDays = 0 }, userInput) {
  const name = String(company || '').trim().slice(0, 120);
  if (!name) fail(400, 'Business name is required');
  if (!INDUSTRIES[industry]) fail(400, 'Choose an industry');
  const user = await prepareUser(db, { ...userInput, role: 'owner' });
  if (!COUNTRIES[country]) fail(400, 'Choose your country');
  // An unknown time zone falls back to the country's main one.
  const settings = JSON.stringify({ region: { country, ...(typeof timezone === 'string' && timezone.length < 60 && { timezone }) } });
  const org = { id: uid(), name, industry };
  const trial = trialDays ? addDays(localDate(new Date(), regionOf(settings).timezone), trialDays) : null;
  await db.run('INSERT INTO orgs (id, name, industry, public_key, is_platform, trial_ends, currency, settings, created_at) VALUES (?,?,?,?,?,?,?,?,?)', org.id, name, industry, randomToken(12), platform ? 1 : 0, trial, country === 'IN' ? 'inr' : 'usd', settings, now());
  await saveUser(db, org.id, user);
  await audit(db, org.id, user, 'setup', 'users', user.id, user.email);
  return { org, user };
}

/** Emails a link that confirms the address belongs to this person. Does nothing when email is not set up. */
async function sendVerification(env, user, request) {
  if (!emailOn(env)) return false;
  const token = randomToken();
  await env.db.run('DELETE FROM verifications WHERE user_id = ?', user.id);
  await env.db.run('INSERT INTO verifications (token_hash, user_id, expires_at) VALUES (?,?,?)', await sha256(token), user.id, Math.floor(Date.now() / 1000) + 3 * 86400);
  const site = (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '');
  return sendEmail(env, {
    to: user.email,
    subject: 'Confirm your email for KnightArc',
    text: `Hi ${user.name},\n\nPlease confirm this is your email address, so we can send you password resets and your morning list:\n${site}/verify?token=${token}\n\nThe link works for 3 days. If you did not sign up for KnightArc, ignore this email.\n\nKnightArc`,
  });
}

export async function platformOrg(db) {
  return db.one('SELECT * FROM orgs WHERE is_platform = 1 LIMIT 1');
}

export async function authRoutes(request, env, action) {
  const db = env.db;
  if (action === 'status') {
    const current = await session(request, db);
    return json({ needsSetup: !(await platformOrg(db)), user: current?.user || null });
  }
  if (request.method !== 'POST') fail(405, 'Method not allowed');
  const body = await readJson(request, 5000);

  // First run: create our own company, which runs the platform.
  if (action === 'setup') {
    await rateLimit(db, `setup:${ip(request)}`, 5, 900);
    if (await platformOrg(db)) fail(403, 'Setup is already complete');
    if (!env.SETUP_TOKEN) fail(503, 'Set the SETUP_TOKEN secret first');
    if (!safeEqual(String(body.setupToken || ''), env.SETUP_TOKEN)) fail(403, 'Wrong setup token');
    const { user } = await createOrg(db, { company: body.company, industry: 'startup', platform: true }, body);
    return startSession(request, db, user);
  }

  if (action === 'signup') {
    if (body.website) fail(400, 'Could not sign up');
    await rateLimit(db, `signup:${ip(request)}`, Number(env.SIGNUP_LIMIT) || 5, 3600);
    if (!body.acceptTerms) fail(400, 'Please accept the terms and privacy policy');
    const pricing = await loadPricing(db);
    const { org, user } = await createOrg(db, { company: body.company, industry: body.industry, country: body.country, timezone: body.timezone, trialDays: pricing.trialDays }, body);
    // Every signup becomes a deal in our own pipeline.
    const us = await platformOrg(db);
    if (us) {
      await store(db, us).create('leads', {
        name: user.name, email: user.email, phone: String(body.phone || '').slice(0, 30), company: org.name,
        interest: `${INDUSTRIES[org.industry].name}, ${body.country && COUNTRIES[body.country] ? body.country : 'IN'}`, stage: 'discovery', source: 'website', priority: 'hot', nextFollowUp: todayLocal(),
      }, null);
    }
    await sendVerification(env, user, request).catch((e) => console.error('[verify] send failed', e));
    return startSession(request, db, user);
  }

  // Confirm an email address from the link we sent; works signed in or not.
  if (action === 'verify') {
    const token = String(body.token || '');
    const row = /^[a-f0-9]{64}$/.test(token) && await db.one('SELECT * FROM verifications WHERE token_hash = ? AND expires_at > ?', await sha256(token), Math.floor(Date.now() / 1000));
    if (!row) fail(400, 'This link has expired or was already used. Sign in and ask for a new one from the banner at the top.');
    await db.run('UPDATE users SET verified_at = ? WHERE id = ?', now(), row.user_id);
    await db.run('DELETE FROM verifications WHERE user_id = ?', row.user_id);
    const user = await db.one('SELECT * FROM users WHERE id = ?', row.user_id);
    await audit(db, user.org_id, user, 'update', 'users', user.id, 'Email confirmed');
    return json({ ok: true });
  }
  if (action === 'verify-send') {
    const current = await session(request, db);
    if (!current) fail(401, 'Sign in first');
    if (current.user.emailVerified) return json({ ok: true, already: true });
    if (!emailOn(env)) fail(503, 'Email is not set up yet');
    await rateLimit(db, `verify:${current.user.id}`, 3, 3600);
    const user = await db.one('SELECT * FROM users WHERE id = ?', current.user.id);
    await sendVerification(env, user, request);
    return json({ ok: true });
  }

  if (action === 'login') {
    const email = String(body.email || '').trim().toLowerCase();
    await rateLimit(db, `login:${ip(request)}`, 20, 900);
    await rateLimit(db, `login:${email}`, 8, 900);
    const row = await db.one('SELECT * FROM users WHERE email = ? AND active = 1', email);
    // Hash even for unknown emails so response time does not reveal which accounts exist.
    const ok = await verifyPassword(String(body.password || ''), row?.pass || '00:00');
    if (!row || !ok) fail(401, 'Wrong email or password');
    const org = await db.one('SELECT * FROM orgs WHERE id = ?', row.org_id);
    if (org && !(await seatHolders(db, org)).has(row.id)) {
      fail(402, 'Your business has more people signed up than its plan allows. Ask the owner to add users under Plan & billing, or to deactivate an account.');
    }
    if (mfaOf(row).on) {
      if (!body.code) return json({ needCode: true });
      await rateLimit(db, `code:${row.id}`, 6, 900);
      if (!(await secondStep(db, row, body.code))) fail(401, 'That code did not work. Use the 6-digit code from your authenticator app, or a recovery code.');
    }
    await audit(db, row.org_id, row, 'login', 'users', row.id, email);
    return startSession(request, db, row);
  }

  if (action === 'logout') {
    const token = readToken(request);
    if (token) await db.run('DELETE FROM sessions WHERE token_hash = ?', await sha256(token));
    return json({ ok: true }, 200, { 'set-cookie': cookie(request, '', 0) });
  }

  if (action === '2fa') {
    const current = await session(request, db);
    if (!current) fail(401, 'Please sign in');
    const row = await db.one('SELECT * FROM users WHERE id = ?', current.user.id);
    const mfa = mfaOf(row);
    await rateLimit(db, `2fa:${row.id}`, 10, 900);
    if (body.step === 'start') {
      if (mfa.on) fail(409, 'Two-step sign-in is already on');
      const secret = newSecret();
      await db.run('UPDATE users SET mfa = ? WHERE id = ?', JSON.stringify({ pending: secret }), row.id);
      return json({ secret, url: otpauthUrl(secret, row.email) });
    }
    if (body.step === 'confirm') {
      if (!mfa.pending || (await checkTotp(mfa.pending, body.code)) === null) fail(400, 'That code did not match. Check the time on your phone and try the newest code.');
      const codes = Array.from({ length: 8 }, () => randomToken(5));
      await db.run('UPDATE users SET mfa = ? WHERE id = ?', JSON.stringify({ on: true, secret: mfa.pending, recovery: await Promise.all(codes.map(sha256)) }), row.id);
      await audit(db, row.org_id, row, 'update', 'users', row.id, 'Two-step sign-in turned on');
      return json({ on: true, recovery: codes });
    }
    if (body.step === 'off') {
      if (!(await verifyPassword(String(body.password || ''), row.pass))) fail(400, 'Password is wrong');
      if (mfa.on && !(await secondStep(db, row, body.code))) fail(400, 'Enter a current code or a recovery code');
      await db.run('UPDATE users SET mfa = NULL WHERE id = ?', row.id);
      await audit(db, row.org_id, row, 'update', 'users', row.id, 'Two-step sign-in turned off');
      return json({ on: false });
    }
    fail(400, 'Unknown step');
  }

  if (action === 'password') {
    const current = await session(request, db);
    if (!current) fail(401, 'Please sign in');
    await rateLimit(db, `password:${current.user.id}`, 8, 900);
    const row = await db.one('SELECT * FROM users WHERE id = ?', current.user.id);
    if (!(await verifyPassword(String(body.current || ''), row.pass))) fail(400, 'Current password is wrong');
    checkPassword(body.next);
    await db.run('UPDATE users SET pass = ? WHERE id = ?', await hashPassword(body.next), row.id);
    await db.run('DELETE FROM sessions WHERE user_id = ?', row.id);
    return startSession(request, db, row);
  }
  return fail(404, 'Not found');
}

export async function userRoutes(request, env, { user: me, org }, id) {
  const db = env.db;
  if (request.method === 'GET') {
    const rows = await db.all('SELECT * FROM users WHERE org_id = ? ORDER BY name', org.id);
    const manager = MANAGERS.includes(me.role);
    return json({ items: rows.map((u) => (manager ? pub(u) : { id: u.id, name: u.name, active: !!u.active })) });
  }
  if (me.role !== 'owner') fail(403, 'Only the owner can manage staff accounts');
  const body = await readJson(request, 5000);
  const seatFree = async () => {
    const { n } = await db.one('SELECT COUNT(*) AS n FROM users WHERE org_id = ? AND active = 1', org.id);
    const { seats, readOnly } = entitlement(org, await loadPricing(db));
    if (readOnly) fail(402, READ_ONLY_MESSAGE);
    if (Number(n) >= seats) fail(402, `Your plan allows ${seats} users. Add seats to invite more.`);
  };
  if (request.method === 'POST') {
    await seatFree();
    const user = await prepareUser(db, body);
    await saveUser(db, org.id, user);
    await audit(db, org.id, me, 'create', 'users', user.id, user.email);
    return json(pub(user), 201);
  }
  if (request.method === 'PUT' && id) {
    const row = await db.one('SELECT * FROM users WHERE id = ? AND org_id = ?', id, org.id);
    if (!row) fail(404, 'Not found');
    const role = body.role ?? row.role;
    const active = body.active === undefined ? row.active : body.active ? 1 : 0;
    const name = String(body.name ?? row.name).trim().slice(0, 100);
    if (!ROLES.includes(role)) fail(400, 'Unknown role');
    if (id === me.id && (role !== 'owner' || !active)) fail(400, 'You cannot demote or disable yourself');
    if (active && !row.active) await seatFree();
    let { pass } = row;
    if (body.password) { checkPassword(body.password); pass = await hashPassword(body.password); }
    await db.run('UPDATE users SET name = ?, role = ?, active = ?, pass = ? WHERE id = ?', name, role, active, pass, id);
    if (!active || body.password) await db.run('DELETE FROM sessions WHERE user_id = ?', id);
    await audit(db, org.id, me, 'update', 'users', id, row.email);
    return json(pub({ ...row, name, role, active }));
  }
  return fail(405, 'Method not allowed');
}

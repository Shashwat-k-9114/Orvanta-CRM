export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
  });

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const fail = (status, message) => { throw new HttpError(status, message); };

export const now = () => new Date().toISOString();
export const uid = () => crypto.randomUUID();

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const randomToken = (bytes = 32) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
export const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

const ITERATIONS = 210000;
async function pbkdf2(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: ITERATIONS }, key, 256));
}
export async function hashPassword(password) {
  const salt = randomToken(16);
  return `${salt}:${await pbkdf2(password, salt)}`;
}
export function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export async function verifyPassword(password, stored) {
  const [salt, expected] = String(stored).split(':');
  return safeEqual(await pbkdf2(password, salt), expected || '');
}

/** Fixed-window limiter. */
export async function rateLimit(db, bucket, max, windowSec) {
  const t = Math.floor(Date.now() / 1000);
  const row = await db.one(
    `INSERT INTO rate_limits (bucket, window_start, hits) VALUES (?, ?, 1)
     ON CONFLICT(bucket) DO UPDATE SET
       hits = CASE WHEN rate_limits.window_start <= ? THEN 1 ELSE rate_limits.hits + 1 END,
       window_start = CASE WHEN rate_limits.window_start <= ? THEN ? ELSE rate_limits.window_start END
     RETURNING hits`,
    bucket, t, t - windowSec, t - windowSec, t,
  );
  if (Number(row.hits) > max) fail(429, 'Too many attempts. Please try again later.');
}

export async function readJson(request, limit = 600000) {
  const text = await request.text();
  if (text.length > limit) fail(413, 'Request too large');
  try { return JSON.parse(text || '{}'); } catch { return fail(400, 'Invalid JSON'); }
}

// Vercel + Neon wiring.
import { neon } from '@neondatabase/serverless';
import { r2From } from './r2.js';
import { database, files } from './db.js';

let env;
export function vercelEnv() {
  if (env) return env;
  let db;
  if (process.env.DATABASE_URL) {
    const sql = neon(process.env.DATABASE_URL);
    db = database((text, params) => sql.query(text, params));
  }
  env = { db, files: db && files(db, r2From(process.env)), SETUP_TOKEN: process.env.SETUP_TOKEN, SITE_URL: process.env.SITE_URL, ...Object.fromEntries(['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET', 'RESEND_API_KEY', 'EMAIL_FROM', 'CRON_SECRET'].map((k) => [k, process.env[k]])) };
  return env;
}

/** Rebuild the original URL from the rewrite; take the visitor address only from Vercel's header. */
export function originalRequest(request, prefix = '') {
  const url = new URL(request.url);
  const path = url.searchParams.get('__path') || '';
  url.searchParams.delete('__path');
  url.pathname = `${prefix}/${path.replace(/^\/+/, '')}`;
  const headers = new Headers(request.headers);
  headers.set('x-client-ip', request.headers.get('x-real-ip') || 'local');
  const body = ['GET', 'HEAD'].includes(request.method) ? undefined : request.body;
  return new Request(url, { method: request.method, headers, body, ...(body && { duplex: 'half' }) });
}

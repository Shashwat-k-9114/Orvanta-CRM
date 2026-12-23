// Runs the whole product on your own computer. No accounts needed: data is kept in ./.data.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { PGlite } from '@electric-sql/pglite';
import { r2From } from './r2.js';
import { database, files, statements } from './db.js';
import { handleApi } from './app.js';
import { handlePage } from './pages.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const envFile = join(root, '.env.local');
if (!existsSync(envFile)) writeFileSync(envFile, `SETUP_TOKEN=${randomBytes(18).toString('hex')}\n`);
const setupToken = readFileSync(envFile, 'utf8').match(/^SETUP_TOKEN=(.+)$/m)?.[1].trim();

const dataDir = join(root, process.env.DATA_DIR || '.data');
await mkdir(dataDir, { recursive: true });
const pg = new PGlite(join(dataDir, 'pg'));
for (const s of statements()) await pg.query(s);
const db = database(async (sql, params) => (await pg.query(sql, params)).rows);
const env = { db, files: files(db, r2From(process.env)), SETUP_TOKEN: setupToken, SIGNUP_LIMIT: process.env.SIGNUP_LIMIT, SITE_URL: process.env.SITE_URL, ...Object.fromEntries(['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET', 'RESEND_API_KEY', 'EMAIL_FROM', 'CRON_SECRET'].map((k) => [k, process.env[k]])) };

const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const template = readFileSync(join(dist, 'index.html'), 'utf8');
const port = Number(process.env.PORT) || 4000;

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const type = TYPES[extname(url.pathname)];
    if (type) {
      const file = normalize(join(dist, url.pathname));
      if (!file.startsWith(dist) || !existsSync(file)) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'content-type': type }).end(await readFile(file));
      return;
    }
    const headers = new Headers(req.headers);
    headers.set('x-client-ip', req.socket.remoteAddress || 'local');
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const request = new Request(url, { method: req.method, headers, ...(hasBody && { body: Readable.toWeb(req), duplex: 'half' }) });
    const response = url.pathname.startsWith('/api/') ? await handleApi(request, env) : handlePage(request, env, template);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    res.writeHead(500).end('Server error');
  }
}).listen(port, '127.0.0.1', () => console.log(`Ready on http://127.0.0.1:${port}\nFirst run: open /setup and use the SETUP_TOKEN in .env.local`));

// Postgres access: Neon in production, an embedded Postgres (PGlite) on your own computer.
import { readFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';

export const statements = () => readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')
  .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('--'));

/** `query(sql, params)` must resolve to an array of rows. SQL uses ? placeholders. */
export function database(query) {
  const run = (sql, params) => { let n = 0; return query(sql.replace(/\?/g, () => `$${++n}`), params.map((v) => (v === undefined ? null : v))); };
  return {
    all: (sql, ...p) => run(sql, p),
    one: async (sql, ...p) => (await run(sql, p))[0] ?? null,
    run: async (sql, ...p) => { await run(sql, p); },
  };
}

export const files = (db) => ({
  async put(orgId, key, type, bytes) {
    const raw = Buffer.from(bytes);
    const packed = gzipSync(raw);
    const gzipped = packed.length < raw.length * 0.95;
    const stored = gzipped ? packed : raw;
    await db.run("INSERT INTO files (key, org_id, content_type, size, gzipped, data) VALUES (?,?,?,?,?,decode(?, 'base64'))",
      key, orgId, type, stored.length, gzipped ? 1 : 0, stored.toString('base64'));
  },
  async get(orgId, key) {
    const row = await db.one("SELECT gzipped, encode(data, 'base64') AS data FROM files WHERE org_id = ? AND key = ?", orgId, key);
    if (!row) return null;
    const bytes = Buffer.from(row.data, 'base64');
    return row.gzipped ? gunzipSync(bytes) : bytes;
  },
  delete: (orgId, key) => db.run('DELETE FROM files WHERE org_id = ? AND key = ?', orgId, key),
  used: async (orgId) => Number((await db.one('SELECT COALESCE(SUM(size),0) AS n FROM files WHERE org_id = ?', orgId)).n),
});

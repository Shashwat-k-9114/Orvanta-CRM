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

/**
 * Uploaded files. The table is the index (owner, type, size); the bytes live in Cloudflare R2 when a bucket is
 * configured, otherwise in the table itself. Files saved before R2 was switched on keep working and are moved
 * across in batches by `moveToR2`.
 */
export const files = (db, bucket = null) => ({
  inR2: !!bucket,
  async put(orgId, key, type, bytes) {
    const raw = Buffer.from(bytes);
    const packed = gzipSync(raw);
    const gzipped = packed.length < raw.length * 0.95;
    const stored = gzipped ? packed : raw;
    if (bucket) {
      await bucket.put(`${orgId}/${key}`, stored);
      await db.run("INSERT INTO files (key, org_id, content_type, size, gzipped, data, location) VALUES (?,?,?,?,?,NULL,'r2')", key, orgId, type, stored.length, gzipped ? 1 : 0);
      return;
    }
    await db.run("INSERT INTO files (key, org_id, content_type, size, gzipped, data, location) VALUES (?,?,?,?,?,decode(?, 'base64'),'db')",
      key, orgId, type, stored.length, gzipped ? 1 : 0, stored.toString('base64'));
  },
  async get(orgId, key) {
    const row = await db.one("SELECT gzipped, location, encode(data, 'base64') AS data FROM files WHERE org_id = ? AND key = ?", orgId, key);
    if (!row) return null;
    let bytes;
    if (row.location === 'r2') {
      if (!bucket) throw new Error('This file is in R2 but R2 is not configured. Set the R2_* environment variables.');
      const got = await bucket.get(`${orgId}/${key}`);
      if (!got) return null;
      bytes = Buffer.from(got);
    } else bytes = Buffer.from(row.data, 'base64');
    return row.gzipped ? gunzipSync(bytes) : bytes;
  },
  async delete(orgId, key) {
    const row = await db.one('SELECT location FROM files WHERE org_id = ? AND key = ?', orgId, key);
    if (row?.location === 'r2' && bucket) await bucket.delete(`${orgId}/${key}`);
    await db.run('DELETE FROM files WHERE org_id = ? AND key = ?', orgId, key);
  },
  used: async (orgId) => Number((await db.one('SELECT COALESCE(SUM(size),0) AS n FROM files WHERE org_id = ?', orgId)).n),
  /** Moves up to `limit` files that are still in the database into R2. Safe to run again; returns how many are left. */
  async moveToR2(limit = 25) {
    if (!bucket) return { moved: 0, left: null, configured: false };
    const rows = await db.all("SELECT key, org_id, encode(data, 'base64') AS data FROM files WHERE (location IS NULL OR location = 'db') AND data IS NOT NULL LIMIT ?", limit);
    for (const r of rows) {
      await bucket.put(`${r.org_id}/${r.key}`, Buffer.from(r.data, 'base64'));
      await db.run("UPDATE files SET data = NULL, location = 'r2' WHERE key = ? AND org_id = ?", r.key, r.org_id);
    }
    const { n } = await db.one("SELECT COUNT(*) AS n FROM files WHERE (location IS NULL OR location = 'db') AND data IS NOT NULL");
    return { moved: rows.length, left: Number(n), configured: true };
  },
});

/**
 * One-time data changes, each recorded in `settings` so it runs once. Called by the Vercel build.
 * no-free-plan: accounts that were on the old free plan get a fresh 14-day trial from launch, not an instant lock.
 */
export async function migrate(db, today = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10)) {
  const done = [];
  if (!(await db.one("SELECT key FROM settings WHERE key = 'migration:no-free-plan'"))) {
    const until = new Date(Date.parse(`${today}T00:00:00Z`) + 14 * 86400000).toISOString().slice(0, 10);
    await db.run('UPDATE orgs SET trial_ends = ? WHERE is_platform = 0 AND paid_until IS NULL AND (trial_ends IS NULL OR trial_ends < ?)', until, until);
    await db.run("INSERT INTO settings (key, data) VALUES ('migration:no-free-plan', ?)", JSON.stringify({ at: new Date().toISOString(), trialEnds: until }));
    done.push('no-free-plan');
  }
  return done;
}

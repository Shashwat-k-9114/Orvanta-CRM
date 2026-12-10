// For when you are locked out of your own account: node scripts/reset-password.mjs you@example.com
// Uses DATABASE_URL if set (your live database), otherwise the local data folder (stop the app first).
import { database, statements } from '../server/db.js';
import { hashPassword, randomToken } from '../server/util.js';

const email = String(process.argv[2] || '').trim().toLowerCase();
if (!email) throw new Error('Give the email address of the account');
let query;
let close = () => {};
if (process.env.DATABASE_URL) {
  const sql = (await import('@neondatabase/serverless')).neon(process.env.DATABASE_URL);
  query = (text, params) => sql.query(text, params);
} else {
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = new PGlite(`${process.env.DATA_DIR || '.data'}/pg`);
  for (const s of statements()) await pg.query(s);
  query = async (text, params) => (await pg.query(text, params)).rows;
  close = () => pg.close();
}
const db = database(query);
const user = await db.one('SELECT id FROM users WHERE email = ?', email);
if (!user) console.log('No account with that email');
else {
  const temporary = randomToken(8);
  await db.run('UPDATE users SET pass = ?, active = 1 WHERE id = ?', await hashPassword(temporary), user.id);
  await db.run('DELETE FROM sessions WHERE user_id = ?', user.id);
  console.log(`Temporary password (change it after signing in): ${temporary}`);
}
await close();

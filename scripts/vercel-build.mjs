// Hands the HTML shell to api/page.js, and creates any missing tables.
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';
import { statements, database, migrate } from '../server/db.js';

writeFileSync('server/template.generated.js', `export default ${JSON.stringify(readFileSync('dist/index.html', 'utf8'))};\n`);
rmSync('dist/index.html');
if (process.env.DATABASE_URL) {
  const sql = neon(process.env.DATABASE_URL);
  for (const s of statements()) await sql.query(s);
  const done = await migrate(database((text, params) => sql.query(text, params)));
  console.log('Database is up to date', done.length ? `(ran: ${done.join(', ')})` : '');
} else console.warn('DATABASE_URL is not set: the site will build, but the app will not work.');

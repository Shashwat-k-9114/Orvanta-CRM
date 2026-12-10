// Hands the HTML shell to api/page.js, and creates any missing tables.
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';
import { statements } from '../server/db.js';

writeFileSync('server/template.generated.js', `export default ${JSON.stringify(readFileSync('dist/index.html', 'utf8'))};\n`);
rmSync('dist/index.html');
if (process.env.DATABASE_URL) {
  const sql = neon(process.env.DATABASE_URL);
  for (const s of statements()) await sql.query(s);
  console.log('Database is up to date');
} else console.warn('DATABASE_URL is not set: the site will build, but the app will not work.');

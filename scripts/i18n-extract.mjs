// Lists every English text the app can show, for translation. Usage: node scripts/i18n-extract.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { transformSync } from '@babel/core';
import i18nBabel, { words } from './i18n-babel.mjs';
import { INDUSTRY_LIST } from '../shared/industries.js';
import { buildSchema } from '../shared/schema.js';
import { APPS, FOLIOS } from '../shared/specialist.js';
import { FEATURE_LABELS } from '../shared/pricing.js';
import { regionOf } from '../shared/region.js';

const root = new URL('..', import.meta.url);
const cap = (v) => String(v).replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

/** { screens, shared, trades }: text in screens, headings every edition has, and headings of particular trades. */
export function catalogue() {
  const screens = new Set();
  const files = [...readdirSync(new URL('src/app/', root)).filter((f) => f.endsWith('.jsx')).map((f) => `src/app/${f}`), 'src/PayQr.jsx', 'src/site/Account.jsx'];
  for (const f of files) {
    transformSync(readFileSync(new URL(f, root), 'utf8'), { babelrc: false, configFile: false, filename: f, parserOpts: { plugins: ['jsx'] }, plugins: [[i18nBabel, { onString: (s) => words(s.replace(/\{\d\}/g, '')) && screens.add(s) }]] });
  }
  const seen = new Map();
  const world = regionOf({ region: { country: 'US' } });
  for (const p of INDUSTRY_LIST) for (const region of [regionOf({}), world]) {
    for (const d of Object.values(buildSchema(p.slug, { stock: true, region }))) {
      const add = (s) => s && words(s) && seen.set(s, (seen.get(s) || new Set()).add(p.slug));
      add(d.label); add(d.one); add(d.doc?.title); add(d.doc?.footer); if (d.doc?.sign) add(d.doc.sign);
      for (const f of d.fields) {
        add(f.label); add(f.help);
        if (f.name !== 'state') (f.options || []).forEach((o) => add(cap(o)));
        (f.columns || []).forEach((c) => { add(c.label); (c.options || []).forEach((o) => add(cap(o))); });
      }
    }
  }
  for (const f of [...Object.values(FEATURE_LABELS), 'Tax report for your accountant', 'Board', 'List', 'Trial', 'Active', 'Good morning', 'Good afternoon', 'Good evening', 'Everything', 'Money', 'Operations', 'Finance', 'Setup', 'Your industry',
    'Visits', 'Performance', 'With the doctor', 'Waiting', 'Booked, not arrived', 'Seen today', 'No class set', 'Pre-auth', 'Legal name', 'Address', 'Phone', 'Email', 'Bank details', '{0} trial', 'Complaint', 'Diagnosis']) screens.add(f);
  for (const a of Object.values(APPS)) screens.add(a.label);
  for (const f of Object.values(FOLIOS)) screens.add(f.action);
  const all = [...seen].filter(([s]) => !screens.has(s));
  return { screens: [...screens].sort(), shared: all.filter(([, t]) => t.size >= 8).map(([s]) => s).sort(), trades: all.filter(([, t]) => t.size < 8).map(([s]) => s).sort() };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const c = catalogue();
  console.log(JSON.stringify(c, null, 0));
}

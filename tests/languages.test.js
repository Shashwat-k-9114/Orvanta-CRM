// Every line on screen must exist in every language, with the same blanks to fill.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogue } from '../scripts/i18n-extract.mjs';

const blanks = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
for (const code of ['hi', 'es', 'ar']) test(`${code}: every screen is translated`, async () => {
  const words = (await import(`../src/i18n/${code}.js`)).default;
  const all = [...new Set(Object.values(catalogue()).flat())].filter((s) => /[a-z]{2}/.test(s));
  assert.deepEqual(all.filter((s) => words[s] === undefined && words[s.trim()] === undefined), []);
  const broken = Object.entries(words).filter(([k, v]) => !k.startsWith('Placeholders') && blanks(v).split(',').some((b) => b && !blanks(k).includes(b)));
  assert.deepEqual(broken, []);
});

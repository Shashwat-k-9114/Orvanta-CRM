import test from 'node:test';
import assert from 'node:assert/strict';
import { INDUSTRY_LIST } from '../shared/industries.js';
import { ITEMS, TRADE, COUNTER, MESSAGES } from '../shared/sandbox.js';
import { MARKET, productFacts } from '../shared/facts.js';
import { pageModel } from '../shared/site.js';
import { buildSchema } from '../shared/schema.js';

test('every edition has a complete demo that matches what the product really has', () => {
  for (const p of INDUSTRY_LIST) {
    assert.equal(ITEMS[p.slug]?.length, 4, p.slug);
    assert.ok(p.terms.quotes?.[1] && p.terms.leads?.[0], p.slug);
    const t = TRADE[p.slug];
    const schema = buildSchema(p.slug);
    if (t?.type === 'book') assert.ok(Object.values(schema).some((d) => d.clash), `${p.slug}: no bookings in the product`);
    if (t?.type === 'stock') assert.ok(schema.products && p.apps.includes('stock'), `${p.slug}: no stock in the product`);
    if (t?.type === 'register') assert.ok(p.apps.includes('attendance'), p.slug);
    if (t?.type === 'visits') assert.ok(p.apps.includes('field'), p.slug);
    if (COUNTER.includes(p.slug)) assert.ok(p.apps.includes('counter'), `${p.slug}: no billing counter in the product`);
    assert.ok(productFacts(p.slug).every(([, v]) => v && !v.includes('undefined')));
  }
  assert.match(MESSAGES.due.hi({ name: 'Ravi', biz: 'Shop', amount: '₹10', what: 'bill' }), /Ravi/);
});

test('outside numbers carry a source and date, and reach the readable page', () => {
  for (const m of MARKET) assert.ok(m.url.startsWith('https://') && m.source && m.asOf);
  const text = JSON.stringify(pageModel('/industries/clinic').blocks);
  assert.match(text, /25.47 billion/);
  assert.match(text, /Pipeline stages/);
  assert.match(JSON.stringify(pageModel('/').blocks), /pib\.gov\.in/);
});

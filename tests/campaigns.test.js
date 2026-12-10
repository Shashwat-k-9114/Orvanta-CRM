import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { INDUSTRY_LIST } from '../shared/industries.js';
import { CAMPAIGNS, ROLES } from '../shared/campaigns.js';
import { pageModel, sitemapPaths } from '../shared/site.js';
import { buildSchema } from '../shared/schema.js';
import { handlePage } from '../server/pages.js';

test('every edition has a campaign that fits the artwork and matches the product', () => {
  for (const p of INDUSTRY_LIST) {
    const c = CAMPAIGNS[p.slug];
    assert.ok(c, p.slug);
    assert.ok(c.sign.length <= 16, `${p.slug} sign`);
    assert.ok(c.message.every((line) => line.length <= 31), `${p.slug} message ${c.message.map((l) => l.length)}`);
    assert.equal(c.moves.length, 3);
    assert.ok(c.moves.every((x) => x.row.length <= 18), `${p.slug} rows`);
    const schema = buildSchema(p.slug);
    for (const x of c.moves) {
      if (x.kind === 'booking') assert.ok(Object.values(schema).some((d) => d.clash), `${p.slug} has no bookings`);
      if (x.kind === 'stock') assert.ok(schema.products, `${p.slug} has no stock`);
    }
    assert.ok(existsSync(new URL(`../public/og/${p.slug}.png`, import.meta.url)), `${p.slug} preview image`);
  }
});

test('every public page is rendered for search and answer engines', async () => {
  const titles = new Set();
  for (const path of sitemapPaths()) {
    const model = pageModel(path);
    assert.equal(model.status, 200, path);
    assert.ok(model.description.length > 20, path);
    assert.ok(!titles.has(model.title), `duplicate title ${model.title}`);
    titles.add(model.title);
  }
  for (const role of Object.keys(ROLES)) assert.ok(sitemapPaths().includes(`/for/${role}`));
  const html = await handlePage(new Request('https://x.test/industries/clinic'), {}, '<title>t</title><div id="root"></div>').text();
  assert.match(html, /og:image" content="https:\/\/x\.test\/og\/clinic\.png/);
  assert.match(html, /FAQPage/);
  assert.match(html, /<h1>CRM for health clinics<\/h1>/);
  assert.match(pageModel('/industries/startup').title, /startups & SaaS/);
  const llms = await handlePage(new Request('https://x.test/llms-full.txt'), {}, '').text();
  assert.match(llms, /\/for\/accounts/);
});

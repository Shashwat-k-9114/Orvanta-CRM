// Prints the text for the link-preview images. Used by scripts/og.py.
import { BRAND } from '../shared/brand.js';
import { INDUSTRY_LIST } from '../shared/industries.js';
import { CAMPAIGNS, lower } from '../shared/campaigns.js';
console.log(JSON.stringify([{ file: 'home', brand: BRAND.name, kicker: 'CRM for Indian businesses', title: 'Open it. Know your next move.', color: '#0e5e4a' },
  ...INDUSTRY_LIST.map((p) => ({ file: p.slug, brand: BRAND.name, kicker: 'CRM for ' + lower(p.name), title: CAMPAIGNS[p.slug].headline, color: CAMPAIGNS[p.slug].color }))]));

// Prints the text for the link-preview images. Used by scripts/og.py.
import { BRAND } from '../shared/brand.js';
import { INDUSTRY_LIST } from '../shared/industries.js';
import { tradeName } from '../shared/localise.js';
import { regionOf } from '../shared/region.js';
import { CAMPAIGNS, lower } from '../shared/campaigns.js';
const world = regionOf({ region: { country: 'US' } });
console.log(JSON.stringify([{ file: 'home', brand: BRAND.name, kicker: 'The CRM that tells you what to do next', title: 'Always one move ahead.', job: ['Collect $120 from Ravi', 'Bill waiting 6 days'], color: '#0e5e4a' },
  ...INDUSTRY_LIST.map((p) => ({ file: p.slug, brand: BRAND.name, kicker: 'CRM for ' + lower(tradeName(p, world)), title: CAMPAIGNS[p.slug].headline, job: [CAMPAIGNS[p.slug].moves.find((m) => !/₹/.test(m.title)).title, lower(tradeName(p, world))], color: CAMPAIGNS[p.slug].color }))]));

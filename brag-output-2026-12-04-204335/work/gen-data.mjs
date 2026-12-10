// Pulls the real campaign copy and edition names from the project into the video's data file.
import { CAMPAIGNS } from '../../shared/campaigns.js';
import { INDUSTRY_LIST } from '../../shared/industries.js';
import { writeFileSync } from 'node:fs';
const pick = ['retail', 'clinic', 'restaurant', 'manufacturing', 'education', 'hotel', 'fitness', 'construction'];
const trades = pick.map((s) => ({ slug: s, trade: INDUSTRY_LIST.find((p) => p.slug === s).name, ...CAMPAIGNS[s] }));
writeFileSync(new URL('./data.js', import.meta.url), `window.TRADES=${JSON.stringify(trades)};\nwindow.EDITIONS=${JSON.stringify(INDUSTRY_LIST.map((p) => p.name))};\n`);
console.log(INDUSTRY_LIST.length, INDUSTRY_LIST.map((p) => p.name).join(' | '));

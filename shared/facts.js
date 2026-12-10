// Numbers the website states. Product numbers are computed from the product itself;
// outside numbers carry their source and the date they describe.
import { INDUSTRIES, INDUSTRY_LIST } from './industries.js';
import { DEFAULT_PRICING, money } from './pricing.js';
import { APPS } from './specialist.js';
import { buildSchema } from './schema.js';

export const MARKET = [
  {
    value: '25.47 billion',
    text: 'UPI payments were made in India in October 2026, worth ₹31.53 lakh crore.',
    source: 'NPCI data, as reported by Entrepreneur India',
    url: 'https://india.entrepreneur.com/business-news/upi-hits-record-25-47-bn-transactions-in-october-daily-value-crosses-inr-1-l-cr',
    asOf: 'October 2026',
  },
  {
    value: '8.7 crore',
    text: 'enterprises had registered on the government’s Udyam portals by June 2026.',
    source: 'Press Information Bureau, Government of India',
    url: 'https://pib.gov.in/PressReleasePage.aspx?PRID=2278107',
    asOf: 'June 2026',
  },
];

const modulesOf = (slug) => Object.values(buildSchema(slug)).filter((d) => !d.hidden && d.group !== 'Setup');

/** [label, value] pairs that are true by construction. */
export function productFacts(slug) {
  const p = INDUSTRIES[slug];
  const { plans, trialDays } = DEFAULT_PRICING;
  const stages = p.stages.map((s) => s.replace(/-/g, ' '));
  return [
    ['Pipeline stages', `${stages.length}: ${stages.join(', ')}`],
    ['Ready-made sections', `${modulesOf(slug).length}, named in your trade’s words`],
    ['Specialist tools', p.apps.length ? `${p.apps.length}: ${p.apps.map((a) => APPS[a].label).join(', ')}` : 'Quotes, orders and dated follow-ups'],
    ['Message languages', 'English and Hindi'],
    ['Free plan', `Up to ${plans.free.maxUsers} users, no time limit`],
    ['Paid plans', `From ${money(plans.starter.inr)} per user per month, billed annually`],
    ['Trial', `${trialDays} days of Growth, no card`],
  ];
}

export const siteFacts = () => [
  ['Industry editions', String(INDUSTRY_LIST.length)],
  ['Free plan', `Up to ${DEFAULT_PRICING.plans.free.maxUsers} users`],
  ['Paid plans', `From ${money(DEFAULT_PRICING.plans.starter.inr)} per user per month, billed annually`],
  ['Message languages', 'English and Hindi'],
  ['Payments', 'UPI codes on bills, paid straight to your own UPI ID'],
];

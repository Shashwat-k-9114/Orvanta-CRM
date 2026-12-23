// Marketing copy and SEO for every public page. Used by the website and by server rendering.
import { BRAND, hasEmail } from './brand.js';
import { INDUSTRIES, INDUSTRY_LIST } from './industries.js';
import { buildSchema } from './schema.js';
import { APPS, BOOKING_HIGHLIGHTS, HIGHLIGHTS } from './specialist.js';
import { DEFAULT_PRICING, money } from './pricing.js';
import { CAMPAIGNS, ROLES, PLAYBOOK, faqFor, lower } from './campaigns.js';
import { MARKET, productFacts, siteFacts } from './facts.js';

const marketLines = () => MARKET.map((m) => `${m.value} ${m.text} Source: ${m.source}, ${m.asOf} (${m.url}).`);

export const FEATURES = [
  ['Today’s Moves', 'Each day the app ranks what needs you: money to collect, follow-ups, expiring stock and dates about to be missed, with a message ready in seven languages.'],
  ['Leads & pipeline', 'Capture enquiries from your own web form, drag them through stages and never miss a follow-up.'],
  ['One-tap contact', 'Call, WhatsApp, text or email from any record, with reusable message templates.'],
  ['Quotes & invoices', 'Build quotations with live margin, send a private link the client can accept, then invoice with your country’s tax.'],
  ['Orders & operations', 'Track work from confirmed to done, with checklists, suppliers and documents attached.'],
  ['Stock & suppliers', 'Prices, stock levels, expiry dates and low-stock warnings.'],
  ['Money in and out', 'Payments, dues, expenses and a six-month view of bookings against collections.'],
  ['Tools for your trade', 'Each of the 23 editions adds its own: a patient queue and prescriptions for clinics, an OT schedule and discharge summaries for hospitals, recipe costing for restaurants, booking-site calendar sync for hotels, quality checks for factories, a compliance calendar for CAs, 80G receipts for NGOs, and more.'],
  ['WhatsApp Business', 'Connect your own WhatsApp Business number to send messages straight from Today, and to send tomorrow’s appointment reminders automatically each morning.'],
  ['IndiaMART leads', 'Enquiries from your IndiaMART account arrive as hot leads every morning, with no duplicates.'],
  ['Recurring billing', 'Retainers, service contracts, rentals and memberships raise their own invoices on the right day.'],
  ['Printed documents', 'Prescriptions, lab reports, discharge summaries, job cards, lorry receipts, challans, certificates, 80G receipts and more, on your letterhead.'],
  ['UPI payments', 'Show a scan-to-pay code on bills and invoices. Money goes straight to your own UPI ID.'],
  ['GST returns & Tally', 'GSTR-1 files for your CA every month (B2B, B2CL, B2CS and HSN summary), and a Tally import file of your sales vouchers on Growth and Business.'],
  ['Discounts your way', 'Give a discount as an amount or a percentage on the counter, quotations and invoices.'],
  ['Support desk', 'Tickets and complaints with priority and a resolve-by date.'],
  ['Team & roles', 'Owner, manager, sales, operations and accounts see what they should and no more.'],
  ['Works on your phone', 'Install it to your home screen. No app store needed.'],
  ['Two-step sign-in', 'Add a code from Google or Microsoft Authenticator to every sign-in, with recovery codes if a phone is lost.'],
  ['A morning email', 'On Growth and Business, owners get the day’s top moves by email before they open the shop.'],
];

export const FAQS = [
  ['What is KnightArc?', 'KnightArc is a cloud CRM and operations platform. A shared core handles leads, customers, quotes, orders, invoices, payments, documents and support, and an industry edition adds what your kind of business needs.'],
  ['Which countries does it work in?', 'Any of 165 countries. Pick yours and the currency, tax name, phone code, dates and documents follow. Screens are in English, Hindi, Spanish and Arabic; customer messages also in French, German and Portuguese. Some countries require invoices to pass through a government or certified system (for example Mexico, Brazil and Italy); KnightArc does not connect to those yet, so check with your accountant.'],
  ['What makes it different?', 'It is built around Today’s Moves: a short ranked list of what to do now, drawn from your own records by simple rules, with the WhatsApp message already written. Nothing is sent without you, unless you switch on automatic reminders from your own WhatsApp Business number.'],
  ['How much does it cost?', `Plans start at ${money(DEFAULT_PRICING.plans.starter.usd, 'usd')} per user per month, billed annually. In India they start at ${money(DEFAULT_PRICING.plans.starter.inr)} plus 18% GST. Each user brings ${DEFAULT_PRICING.plans.starter.storageGbPerUser} to ${DEFAULT_PRICING.plans.business.storageGbPerUser} GB of storage depending on the plan; extra storage is ${money(DEFAULT_PRICING.storage.usd, 'usd')} (${money(DEFAULT_PRICING.storage.inr)} in India) per GB per month. Larger teams get volume discounts.`],
  ['Is there a free trial?', `Yes. Every new account gets ${DEFAULT_PRICING.trialDays} days of the Growth plan with no card required. After that you choose a plan; until you do, your data stays safe and you can still view and export it.`],
  ['Is GST charged?', 'In India, yes: 18% GST is added to the subscription, CGST and SGST inside our state, IGST from other states. Add your GSTIN to get a tax invoice and claim input tax credit.'],
  ['Which industries are supported?', `${INDUSTRY_LIST.map((p) => p.name).join(', ')}.`],
  ['Can I use my own logo?', 'Yes. The Business plan puts your logo and colour on the app and on the quotations and invoices your clients see.'],
  ['Do you send WhatsApp messages automatically?', 'Only if you connect your own WhatsApp Business account in Settings. Then messages go from your number with one tap, and tomorrow’s appointment reminders can go out each morning on their own. Without it, the buttons open WhatsApp with the message filled in and you press send.'],
  ['Does it take payments?', 'Bills and invoices can show a scan-to-pay code that pays you directly: your UPI ID in India, or your own Stripe, PayPal or other payment link elsewhere. It is not a payment gateway, so you confirm the money arrived and mark the bill paid.'],
  ['Can other companies see my data?', 'No. Every record is tied to your organisation and every request is checked against it. Our own staff console shows account and usage figures, not your records.'],
];

export const PRIVACY = [
  ['What we collect', 'Account details you give us (name, business, email, phone) and the data your team enters into the product.'],
  ['How we use it', 'To run the service, support you and bill you. We do not sell data or use your records for advertising.'],
  ['Your customers’ data', 'You decide what to record about your customers and are responsible for having the right to do so. We process it on your instructions.'],
  ['Location and camera', 'Field staff location is read only when they press check in. The camera is used only while a barcode scanner is open, and pictures are not stored or sent.'],
  ['Children’s data', 'Schools and colleges using the product are responsible for obtaining parental consent where the law requires it.'],
  ['Security', 'Passwords are hashed, sessions use secure cookies and each organisation’s data is isolated. No system is perfectly secure.'],
  ['Deletion and export', 'The owner can download everything, or close the account, from Settings. A closed account is erased 30 days later, and the request can be cancelled until then.'],
];

export const TERMS = [
  ['The service', 'We provide the software on a subscription basis. Features and limits depend on your plan.'],
  ['Payment', 'Paid plans are billed in advance, monthly or annually, plus applicable taxes.'],
  ['Acceptable use', 'Do not use the service for unlawful activity, spam or to store data you have no right to hold.'],
  ['Health and sensitive data', 'The product is a business management tool. It is not a medical device and has not been certified under health-data schemes.'],
  ['Liability', 'The service is provided as is. Keep your own copies of anything critical.'],
];

const crumbs = (...c) => [['Home', '/'], ...c];

/** What an industry edition includes, derived from the product itself so it never drifts. */
export function industryModules(slug) {
  return Object.values(buildSchema(slug)).filter((d) => !d.hidden && d.group !== 'Setup');
}

export function pageModel(path) {
  const org = { '@type': 'Organization', name: BRAND.name, url: BRAND.siteUrl, ...(hasEmail() && { email: BRAND.email }), logo: `${BRAND.siteUrl}/icon.svg` };
  const offers = Object.values(DEFAULT_PRICING.plans).map((p) => ({ '@type': 'Offer', name: p.name, price: p.usd, priceCurrency: 'USD', description: `${p.blurb}. Per user per month, billed annually. ${money(p.inr)} plus GST in India.` }));
  const software = { '@type': 'SoftwareApplication', name: BRAND.name, applicationCategory: 'BusinessApplication', operatingSystem: 'Web, Android, iOS (installable web app)', description: BRAND.description, inLanguage: ['en', 'hi', 'es', 'ar'], featureList: FEATURES.map(([h]) => h), offers, publisher: org };
  const faqLd = { '@type': 'FAQPage', mainEntity: FAQS.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  const page = (title, description, o = {}) => ({ path, title, description, status: 200, ld: [], blocks: [], crumbs: [], noindex: false, ...o });

  const faqOf = (list) => ({ '@type': 'FAQPage', mainEntity: list.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
  if (path === '/for') {
    return page(`CRM for every role | ${BRAND.name}`, 'What owners, managers, sales, operations and accounts teams each get.', { image: 'home', crumbs: crumbs(['For your team', path]), blocks: [['h1', 'Everyone sees their own next move'], ...Object.values(ROLES).flatMap((r) => [['h2', r.name], ['p', r.line]])] });
  }
  const role = path.match(/^\/for\/([a-z]+)$/)?.[1];
  if (role && Object.hasOwn(ROLES, role)) {
    const r = ROLES[role];
    return page(`CRM for ${r.name.toLowerCase()} | ${BRAND.name}`, `${r.headline} ${r.line}`, { image: 'home', crumbs: crumbs(['For your team', '/for'], [r.name, path]), ld: [software], blocks: [['h1', r.headline], ['p', r.line], ['h2', 'What you get'], ['ul', r.points]] });
  }
  if (path === '/') {
    return page(`${BRAND.name} | the CRM that tells you what to do next`, BRAND.description, {
      ld: [org, { '@type': 'WebSite', name: BRAND.name, url: BRAND.siteUrl }, software, faqLd],
      blocks: [['h1', BRAND.tagline], ['p', BRAND.description], ['h2', 'At a glance'], ['ul', siteFacts().map(([k, v]) => `${k}: ${v}`)], ['h2', 'India in numbers'], ['ul', marketLines()], ...FEATURES.flatMap(([h, p]) => [['h2', h], ['p', p]]), ['h2', 'Questions'], ...FAQS.flatMap(([q, a]) => [['h3', q], ['p', a]])],
    });
  }
  if (path === '/industries') {
    return page(`CRM by industry | ${BRAND.name}`, 'Ready-made CRM editions for clinics, hospitals, retail, restaurants, hotels, factories, distributors, startups, travel and more.', {
      crumbs: crumbs(['Industries', path]), blocks: [['h1', 'A CRM for your industry'], ...INDUSTRY_LIST.flatMap((p) => [['h2', p.name], ['p', p.headline]])],
    });
  }
  const m = path.match(/^\/industries\/([a-z]+)$/);
  if (m && Object.hasOwn(INDUSTRIES, m[1])) {
    const p = INDUSTRIES[m[1]];
    const campaign = CAMPAIGNS[p.slug];
    const modules = industryModules(p.slug).map((d) => d.label);
    const apps = p.apps.map((a) => `${APPS[a].label}: ${APPS[a].pitch}`);
    const faq = faqFor(p, apps);
    return page(`CRM for ${lower(p.name)} | ${BRAND.name}`, `${campaign.headline} ${BRAND.name} for ${lower(p.name)}: a daily list of what to do, WhatsApp-ready messages, ${modules.slice(0, 4).join(', ').toLowerCase()} and more.`.slice(0, 300), {
      image: p.slug,
      crumbs: crumbs(['Industries', '/industries'], [p.name, path]),
      ld: [software, { '@type': 'Service', name: `CRM for ${p.name}`, provider: org, areaServed: 'Worldwide', audience: { '@type': 'BusinessAudience', name: p.name } }, faqOf(faq)],
      blocks: [['h1', `CRM for ${lower(p.name)}`], ['p', `${campaign.headline} ${p.headline}`], ['h2', 'At a glance'], ['ul', productFacts(p.slug).map(([k, v]) => `${k}: ${v}`)], ['h2', 'India in numbers'], ['ul', marketLines()], ['h2', 'Problems it solves'], ['ul', p.pains],
        ['h2', 'What a morning looks like (illustrative)'], ['ul', campaign.moves.map((x) => `${x.title}: ${x.why}`)],
        ...(HIGHLIGHTS[p.slug] ? [['h2', 'Built for your trade'], ['ul', HIGHLIGHTS[p.slug]]] : []),
        ['h2', 'Specialist tools'], ['ul', [...(BOOKING_HIGHLIGHTS[p.slug] ? [BOOKING_HIGHLIGHTS[p.slug]] : []), ...apps, 'Day report, spreadsheet import and full data backup']],
        ['h2', 'Your first month'], ['ul', PLAYBOOK.map(([a, b]) => `${a}: ${b}`)], ['h2', 'What is included'], ['ul', modules],
        ['h2', 'Questions'], ...faq.flatMap(([q, a]) => [['h3', q], ['p', a]])],
    });
  }
  if (path === '/pricing') {
    return page(`Pricing | ${BRAND.name}`, `${DEFAULT_PRICING.trialDays}-day free trial, then from ${money(DEFAULT_PRICING.plans.starter.usd, 'usd')} per user per month (${money(DEFAULT_PRICING.plans.starter.inr)} plus GST in India), with storage per user and volume discounts.`, {
      crumbs: crumbs(['Pricing', path]), ld: [software, faqLd],
      blocks: [['h1', 'Simple pricing that scales with you'], ['ul', Object.values(DEFAULT_PRICING.plans).map((p) => `${p.name}: ${money(p.usd, 'usd')} per user per month billed annually (${money(p.inr)} plus GST in India), up to ${p.maxUsers} users, ${p.storageGbPerUser} GB storage per user. ${p.blurb}.`)], ...FAQS.flatMap(([q, a]) => [['h3', q], ['p', a]])],
    });
  }
  const simple = {
    '/tools/payment-reminder': ['Free payment reminder maker', 'Write a polite WhatsApp payment reminder in seven languages. Free, no sign-up, and what you type stays on your device.', [['How it works', 'Enter your business name, the customer name and the amount. Choose a gentle or firm tone, then open WhatsApp and press send.'], ['Privacy', 'The message is written in your browser. Nothing you type is sent to us or stored.']]],
    '/features': ['Features', 'Everything the platform does: pipeline, quotes, invoices, operations, stock, support, documents and roles.', FEATURES],
    '/security': ['Security', 'How accounts and data are protected.', [['Isolation', 'Every record belongs to one organisation and every query is scoped to it.'], ['Accounts', 'Passwords are hashed with PBKDF2; sessions are HttpOnly, SameSite cookies; sign-in attempts are rate limited. Anyone can turn on two-step sign-in with an authenticator app.'], ['Access', 'Five roles limit what each person can see and change.'], ['What we do not claim', 'We do not currently hold ISO 27001, SOC 2, HIPAA or ABDM certification.']]],
    '/privacy': ['Privacy policy', 'How we handle personal data.', PRIVACY],
    '/terms': ['Terms of service', 'The terms for using the service.', TERMS],
    '/contact': ['Contact us', 'Talk to us about your business.', [['Talk to us', hasEmail() ? `Send the form or write to ${BRAND.email}.` : 'Send the form and we will reply.']]],
  }[path];
  if (simple) {
    const [title, description, sections] = simple;
    return page(`${title} | ${BRAND.name}`, description, { crumbs: crumbs([title, path]), blocks: [['h1', title], ...sections.flatMap(([h, p]) => [['h2', h], ['p', p]])] });
  }
  // Application screens: served, never indexed.
  if (/^\/(app(\/.*)?|login|signup|setup|forgot|reset|share\/[a-f0-9]+|f\/[a-f0-9]+)$/.test(path)) return page(BRAND.name, BRAND.tagline, { noindex: true });
  return page(`Page not found | ${BRAND.name}`, 'That page does not exist.', { status: 404, noindex: true, blocks: [['h1', 'Page not found']] });
}

export const sitemapPaths = () => ['/', '/features', '/industries', ...INDUSTRY_LIST.map((p) => `/industries/${p.slug}`), '/pricing', '/tools/payment-reminder', '/for', ...Object.keys(ROLES).map((k) => `/for/${k}`), '/security', '/contact', '/privacy', '/terms'];

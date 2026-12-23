// The home page.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BRAND } from '../../shared/brand.js';
import { INDUSTRIES } from '../../shared/industries.js';
import { GROUPS } from '../../shared/campaigns.js';
import { DEFAULT_PRICING, money } from '../../shared/pricing.js';
import { tradeName } from '../../shared/localise.js';
import { COUNTRIES, countryList, formatMoney, localDate, regionOf, sampleText } from '../../shared/region.js';
import { LANGUAGES } from '../i18n/index.js';
import Board from './Board';
import Sandbox from './Sandbox';
import { MockMoves, MockInvoice, MockPipeline, MockOps } from './Mocks';
import { setCountry, useVisitor } from './visitor';

export const startingPrice = (visitor) => (visitor.india ? money(DEFAULT_PRICING.plans.starter.inr) : money(DEFAULT_PRICING.plans.starter.usd, 'usd'));

const PAIRS = [
  [MockMoves, 'It reads your records so you don’t have to.', 'Overdue bills, quiet quotations, stock about to run out and dates about to slip. Ranked, with the reason beside each one.'],
  [MockInvoice, 'Send the quote. Get the yes. Get paid.', 'Clients open a private link and accept with their name. The invoice carries a scan-to-pay code, and the money goes straight to your account.'],
  [MockPipeline, 'It already speaks your trade.', 'A clinic sees patients and treatment plans. A garage sees job cards. Stages, fields and documents arrive set up.'],
  [MockOps, 'One app for the desk and the floor.', 'Stock, bookings, rooms, tables, field visits and registers share the same customers, so nothing is typed twice.'],
];

const STEPS = [
  ['Pick your trade and country', 'Your words, currency and tax are set before the first screen opens.'],
  ['Bring your list', 'Upload a spreadsheet of customers, or add people as they come.'],
  ['Open Today each morning', 'Clear the list from the top. Each message is already written.'],
];

const TRUST = [
  ['Your data stays yours', 'Every request is checked against your business. Download a full backup whenever you like.'],
  ['Sign-in worth trusting', 'Two-step codes from any authenticator app, and repeated guesses are slowed down.'],
  ['Five roles', 'Sales, operations and accounts each see their own work. Money stays with those who handle it.'],
  ['Leave cleanly', 'Close your account and everything in it is erased after 30 days.'],
];

/** The same invoice for any of the countries the product supports, drawn by the code the product itself uses. */
function World() {
  const visitor = useVisitor();
  const [picked, setPicked] = useState('');
  const country = picked || visitor.country;
  const r = regionOf({ region: { country } });
  const rate = COUNTRIES[country].rate ?? 0;
  const amounts = [1300, 660, 480].map((v) => Number(sampleText(`₹${v}`, r).replace(/[^\d]/g, '')));
  const net = amounts.reduce((a, b) => a + b, 0);
  const tax = (net * rate) / 100;
  const today = localDate(new Date(), r.timezone);
  const date = new Date(`${today}T00:00:00`).toLocaleDateString(r.locale, { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <div className="world">
      <div>
        <h2>At home in {Object.keys(COUNTRIES).length} countries</h2>
        <p className="lede">Choose one and watch the invoice change.</p>
        <label className="world-pick">Country<select value={country} onChange={(e) => setPicked(e.target.value)}>{countryList().map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label>
        <dl className="world-facts">
          <div><dt>Currency</dt><dd>{r.currency}</dd></div>
          <div><dt>Sales tax</dt><dd>{COUNTRIES[country].rate === null ? `${r.tax}, at the rate you set` : `${r.tax} ${rate}%`}</dd></div>
          <div><dt>Tax number</dt><dd>{r.taxId}</dd></div>
          <div><dt>Phone numbers</dt><dd>+{r.dial}</dd></div>
          <div><dt>Screens in</dt><dd>{Object.values(LANGUAGES).map((l) => l.name).join(', ')}</dd></div>
        </dl>
        <p className="fine">Tax rates are the usual ones and can be changed in Settings. Your accountant has the last word.</p>
      </div>
      <div className="world-invoice">
        <article aria-label="Sample invoice">
          <header><div><h4>Meera Store</h4><p>{r.taxId} 0000</p></div><div><h4>Invoice</h4><p>IN/{r.india ? '26-27' : today.slice(0, 4)}/0042<br />{date}</p></div></header>
          <ul>
            {['Basmati rice, 5 kg × 2', 'Sunflower oil, 1 L × 4', 'Tea, 500 g × 2'].map((n, i) => <li key={n}><span>{n}</span><span>{formatMoney(amounts[i], r)}</span></li>)}
            {rate > 0 && <li><span>{r.tax} {rate}%</span><span>{formatMoney(tax, r)}</span></li>}
            <li className="sum"><span>Total</span><span>{formatMoney(r.india ? Math.round(net + tax) : net + tax, r)}</span></li>
          </ul>
        </article>
      </div>
    </div>
  );
}

export const HowItWorks = () => (
  <section className="home-sec">
    <h2>Ready before lunch</h2>
    <ol className="plain-grid steps-plain">{STEPS.map(([h, p]) => <li key={h}><h3>{h}</h3><p>{p}</p></li>)}</ol>
  </section>
);

export default function Landing({ faq, cta }) {
  const visitor = useVisitor();
  return (
    <div className="landing">
      <Board>
        <h1>Always one move ahead.</h1>
        <p className="lede">{BRAND.name} is the CRM that tells you what to do next: who to call, who to bill, what to reorder. The message is already written. You press send.</p>
        <div className="actions"><Link to="/signup" className="btn big">Start free</Link><a href="#try" className="btn ghost big">Try it here</a></div>
        <p className="under">{DEFAULT_PRICING.trialDays} days free, no card. Then {startingPrice(visitor)} a person each month.</p>
      </Board>

      <section className="home-sec" id="try">
        <h2>Use it before you sign up</h2>
        <p className="lede">This is the working app with an invented shop inside. Nothing is saved or sent.</p>
        <Sandbox picker key={visitor.country} />
      </section>

      <section className="home-sec">
        <h2>Less remembering. More doing.</h2>
        {PAIRS.map(([Mock, h, p]) => <div className="pair" key={h}><div><h3>{h}</h3><p>{p}</p></div><div className="pair-view"><Mock /></div></div>)}
      </section>

      <section className="home-sec">
        <h2>Which business is yours?</h2>
        <p className="lede">Each of the {Object.keys(INDUSTRIES).length} editions has its own words, stages, tools and printed documents.</p>
        <ul className="trades-index">{GROUPS.flatMap((g) => g.slugs).map((s) => <li key={s}><Link to={`/industries/${s}`}>{tradeName(INDUSTRIES[s], visitor)}</Link></li>)}</ul>
      </section>

      <section className="home-sec"><World /></section>
      <HowItWorks />

      <section className="home-sec">
        <h2>Plain about how it is protected</h2>
        <div className="plain-grid">{TRUST.map(([h, p]) => <article key={h}><h3>{h}</h3><p>{p}</p></article>)}</div>
        <p className="fine">We do not hold ISO 27001 or SOC 2 certification yet. <Link to="/security">Read the security page</Link></p>
      </section>

      <section className="home-sec"><h2>Questions</h2>{faq}</section>
      {cta}
    </div>
  );
}

/** Country switch in the header and footer. */
export function CountryPicker() {
  const visitor = useVisitor();
  return <label className="country"><span className="sr-only">Country</span><select value={visitor.country} onChange={(e) => setCountry(e.target.value)}>{countryList().map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label>;
}

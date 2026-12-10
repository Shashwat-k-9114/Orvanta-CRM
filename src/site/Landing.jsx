// The home page.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BRAND } from '../../shared/brand.js';
import { INDUSTRIES } from '../../shared/industries.js';
import { GROUPS } from '../../shared/campaigns.js';
import { DEFAULT_PRICING, money } from '../../shared/pricing.js';
import { siteFacts } from '../../shared/facts.js';
import Sandbox from './Sandbox';
import Scene3D, { Object3D } from './Scene3D';
import { Facts, Market } from './Campaign';
import { Icon } from './Icons';
import { MockMoves, MockInvoice, MockPipeline, MockOps, MockReports, ProblemArt } from './Mocks';
import { KnightBoard } from './Knight';

export const Circuit = ({ side }) => (
  <svg className={`circuit ${side}`} viewBox="0 0 220 520" aria-hidden="true">
    {[40, 90, 140, 190].map((x, i) => <path key={x} className="trace" style={{ animationDelay: `${i * 0.9}s` }} d={`M${side === 'left' ? 0 : 220} ${80 + i * 90}H${x}V${200 + i * 60}H${side === 'left' ? x + 30 : x - 30}`} />)}
    {[40, 90, 140, 190].map((x, i) => <circle key={x} cx={side === 'left' ? x + 30 : x - 30} cy={200 + i * 60} r="3.5" />)}
  </svg>
);

const PROBLEMS = [
  ['memory', 'Nobody knows who to chase', 'What is owed lives in a notebook, a phone and someone’s memory.'],
  ['typing', 'Reminders are typed by hand, or never', 'Every follow-up is written from scratch, so most are not sent.'],
  ['stock', 'Stock runs out unnoticed', 'The shelf is empty before anyone thinks to reorder.'],
  ['clash', 'Bookings clash at the desk', 'Two people, one slot, found out when both arrive.'],
];

const SECTIONS = [
  { id: 'today', tab: 'Today', eyebrow: 'Start every morning', title: 'A ranked list of what needs you today', text: 'Money waiting, people to call back, stock running short and dates about to slip, worked out from your own records.', points: [['today', 'Ranked by what matters most'], ['chat', 'Messages written in English or Hindi'], ['users', 'Each role sees only their own work'], ['check', 'Swipe done or later on a phone']], mock: <MockMoves /> },
  { id: 'sell', tab: 'Sell', eyebrow: 'Get paid faster', title: 'Bills, quotations and invoices that collect themselves', text: 'GST invoices and bills carry a UPI code that pays straight into your own account. Clients accept quotations from a link.', points: [['bill', 'Barcode billing counter'], ['check', 'Quotations accepted online'], ['download', 'Day report and full export'], ['today', 'Credit bills land on tomorrow’s list']], mock: <MockInvoice /> },
  { id: 'pipeline', tab: 'Pipeline', eyebrow: 'Win more work', title: 'A pipeline in your trade’s own words', text: 'A clinic sees enquiries and treatment plans. A factory sees RFQs and work orders. Stages and fields arrive set up.', points: [['pipeline', 'Move deals through your stages'], ['chat', 'Call, WhatsApp or email from any record'], ['users', 'Your own enquiry form to share'], ['today', 'Every touch on the timeline']], mock: <MockPipeline /> },
  { id: 'operate', tab: 'Operate', eyebrow: 'Run the floor', title: 'Stock, bookings, visits and registers in the same app', text: 'Switched on only where your trade needs them, and connected to the same customers and the same morning list.', points: [['stock', 'Reorders and purchase orders'], ['calendar', 'Bookings that cannot clash'], ['map', 'Field visits with check-ins'], ['users', 'Attendance, marks and fees']], mock: <MockOps /> },
  { id: 'reports', tab: 'Reports', eyebrow: 'See the whole business', title: 'Numbers you can act on, not decode', text: 'What came in, what is still owed, what was won and who did what, for the owner and for each role.', points: [['chart', 'Collections and dues by day'], ['pipeline', 'Pipeline by stage'], ['users', 'Audit log of every change'], ['download', 'Export to a spreadsheet']], mock: <MockReports /> },
];

export const STEPS = [
  ['phone', 'Choose your trade', 'Sign up and pick from 23 editions. Stages, fields and tools arrive set up.'],
  ['parcel', 'Bring your customers', 'Import a spreadsheet of customers and dues, or add them as they come.'],
  ['chat', 'Open Today each morning', 'Clear the list with WhatsApp messages already written.'],
  ['coins', 'Get paid', 'UPI codes on every bill. Payments land in your own account.'],
];

const TRUST = [
  ['shield', 'Your data stays yours', 'Every record belongs to one organisation, and every request is checked against it.'],
  ['lock', 'Protected sign-in', 'Salted and hashed passwords, two-step sign-in with an authenticator app, and slowed repeat attempts.'],
  ['users', 'Roles and an audit log', 'Five roles with their own views. Changes are recorded with who made them.'],
  ['download', 'Leave whenever you like', 'Download a full backup at any time, in formats a spreadsheet can open.'],
];

function SectionTabs() {
  const [on, setOn] = useState('today');
  useEffect(() => {
    const seen = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && setOn(e.target.id)), { rootMargin: '-45% 0px -50% 0px' });
    SECTIONS.forEach((s) => { const el = document.getElementById(s.id); if (el) seen.observe(el); });
    return () => seen.disconnect();
  }, []);
  return (
    <nav className="section-tabs" aria-label="Product areas">
      <div className="wrap">{SECTIONS.map((s) => <a key={s.id} href={`#${s.id}`} aria-current={on === s.id ? 'true' : undefined}>{s.tab}</a>)}</div>
    </nav>
  );
}

export const Eyebrow = ({ children, light }) => <p className={`eyebrow${light ? ' light' : ''}`}><span>{children}</span></p>;

export const HowItWorks = () => (
  <section className="block forest">
    <div className="wrap framed-dark">
      <Eyebrow light>How it works</Eyebrow>
      <h2>From sign-up to a full morning list in a day</h2>
      <ol className="steps-3d">{STEPS.map(([k, h, p]) => <li key={h}><Object3D kind={k} /><h3>{h}</h3><p>{p}</p></li>)}</ol>
    </div>
  </section>
);

export default function Landing({ faq, cta }) {
  return (
    <div className="landing">
      <section className="hero-dark hero-knight">
        <div className="wrap wide hero-split">
          <div className="hero-copy">
            <p className="hero-kicker">CRM, billing and operations for {Object.keys(INDUSTRIES).length} kinds of Indian business</p>
            <h1>Always one move ahead.</h1>
            <p className="lede">Every morning {BRAND.name} reads your own records and lays out your next moves: who to collect from, who to call back, what to reorder. The WhatsApp message is already written. You press send.</p>
            <div className="actions"><Link to="/signup" className="btn big">Start your free trial</Link><Link to="/contact" className="btn ghost-light big">Book a demo</Link></div>
            <p className="under">{DEFAULT_PRICING.trialDays} days free, no card. Then from {money(DEFAULT_PRICING.plans.starter.inr)} per user per month.</p>
          </div>
          <KnightBoard />
        </div>
      </section>

      <section className="try-band">
        <div className="wrap wide">
          <h2>Make a few moves yourself</h2>
          <p className="lede">Pick a trade and use the real app with sample data. Nothing is saved or sent.</p>
          <div className="hero-app"><Sandbox picker /></div>
        </div>
      </section>

      <section className="trades">
        <div className="wrap framed">
          <p className="trades-title">One board, {Object.keys(INDUSTRIES).length} openings: an edition for each trade</p>
          <div className="trades-grid">
            {GROUPS.flatMap((g) => g.slugs).slice(0, 12).map((s) => <Link key={s} to={`/industries/${s}`}>{INDUSTRIES[s].name}</Link>)}
          </div>
        </div>
      </section>

      <section className="block cream dots">
        <div className="wrap framed">
          <Eyebrow>Why {BRAND.name}</Eyebrow>
          <h2 className="center">Most small businesses run on memory</h2>
          <p className="lede center">And memory does not send reminders, count stock or stop a double booking.</p>
          <div className="problems-grid">
            {PROBLEMS.map(([k, h, p], i) => <article key={k}><p className="mono-label">Problem {i + 1}</p><h3>{h}</h3><p>{p}</p><ProblemArt kind={k} /></article>)}
          </div>
        </div>
      </section>

      <div className="product-area">
      <SectionTabs />
      {SECTIONS.map((s) => (
        <section key={s.id} id={s.id} className="product-sec">
          <div className="wrap framed">
            <Eyebrow>{s.eyebrow}</Eyebrow>
            <h2 className="center">{s.title}</h2>
            <p className="lede center">{s.text}</p>
            <div className="product-frame dots">
              <ul className="product-points">{s.points.map(([i, t]) => <li key={t}><Icon n={i} size={20} />{t}</li>)}</ul>
              <div className="product-view">{s.mock}</div>
            </div>
          </div>
        </section>
      ))}
      </div>

      <section className="block night">
        <div className="wrap framed-dark engine">
          <div>
            <Eyebrow light>A morning, rendered live</Eyebrow>
            <h2>From “who owes me?” to paid by lunch</h2>
            <p className="lede">A real-time 3D render of the app on a phone. Move across it to turn the phone, switch the captions to Hindi, or step through the morning.</p>
          </div>
          <Scene3D />
        </div>
      </section>

      <section className="block cream">
        <div className="wrap framed">
          <Eyebrow>Security</Eyebrow>
          <h2 className="center">Plain about what it protects, and how</h2>
          <div className="trust-grid">{TRUST.map(([i, h, p], k) => <article key={h}>{k === 0 ? <Object3D kind="shield" /> : <span className="trust-icon"><Icon n={i} /></span>}<h3>{h}</h3><p>{p}</p></article>)}</div>
          <p className="fine center">Two-step sign-in is available to every user. We do not yet hold ISO 27001 or SOC 2 certification. <Link to="/security">Read the security page</Link></p>
        </div>
      </section>

      <HowItWorks />

      <section className="block cream">
        <div className="wrap framed glance">
          <div><Eyebrow>At a glance</Eyebrow><h2>{BRAND.name} in numbers you can check</h2><Facts rows={siteFacts()} /></div>
          <div><h3>India in numbers</h3><Market /></div>
        </div>
      </section>

      <section className="block"><div className="wrap narrow"><Eyebrow>Questions</Eyebrow><h2 className="center">All your doubts answered</h2>{faq}</div></section>
      {cta}
    </div>
  );
}

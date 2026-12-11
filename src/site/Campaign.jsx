// Industry pages, role pages and the industry directory.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BRAND } from '../../shared/brand.js';
import { INDUSTRIES, INDUSTRY_LIST } from '../../shared/industries.js';
import { CAMPAIGNS, ROLES, PLAYBOOK, GROUPS, faqFor, lower } from '../../shared/campaigns.js';
import { APPS, BOOKING_HIGHLIGHTS, HIGHLIGHTS } from '../../shared/specialist.js';
import { industryModules } from '../../shared/site.js';
import { MARKET, productFacts } from '../../shared/facts.js';
import { DEFAULT_PRICING, money } from '../../shared/pricing.js';
import Scene3D from './Scene3D';
import { Eyebrow, HowItWorks } from './Landing';
import Sandbox from './Sandbox';
import { Icon } from './Icons';

const GROUP_ICON = { retail: 'store', health: 'health', hospitality: 'hospitality', education: 'education', industry: 'industry', services: 'services' };
const APP_ICON = { counter: 'bill', kitchen: 'today', stock: 'stock', inventory: 'stock', production: 'industry', fees: 'bill', field: 'map', attendance: 'users', exams: 'chart' };
export const groupOf = (slug) => GROUPS.find((g) => g.slugs.includes(slug));

export const Facts = ({ rows }) => <dl className="facts">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;

export const Market = () => (
  <div className="market">
    {MARKET.map((m) => <figure key={m.value}><b>{m.value}</b><figcaption>{m.text} <span>Source: <a href={m.url} target="_blank" rel="noopener noreferrer">{m.source}</a>, {m.asOf}.</span></figcaption></figure>)}
  </div>
);

export const IndustryDirectory = () => (
  <div className="directory">
    {GROUPS.map((g) => (
      <section key={g.key}>
        <h3><Icon n={GROUP_ICON[g.key]} />{g.name}</h3>
        <ul>{g.slugs.map((s) => <li key={s}><Link to={`/industries/${s}`}><b>{INDUSTRIES[s].name}</b><span>{INDUSTRIES[s].headline}</span></Link></li>)}</ul>
      </section>
    ))}
  </div>
);

function Share({ text, path }) {
  const [copied, setCopied] = useState(false);
  const link = `${typeof window === 'undefined' ? BRAND.siteUrl : window.location.origin}${path}`;
  const message = `${text} ${link}`;
  return (
    <div className="share-kit">
      <p className="bubble">{message}</p>
      <div className="actions">
        <a className="btn wa-btn" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(message)}`}>Share on WhatsApp</a>
        <button type="button" className="btn ghost" onClick={() => navigator.clipboard?.writeText(message).then(() => setCopied(true), () => {})}>{copied ? 'Copied' : 'Copy message'}</button>
      </div>
    </div>
  );
}

const Faq = ({ items }) => <div className="faq">{items.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>;

export function IndustryCampaign({ slug, cta, form }) {
  const p = INDUSTRIES[slug];
  const campaign = CAMPAIGNS[slug];
  const group = groupOf(slug);
  const apps = p.apps.map((a) => `${APPS[a].label}: ${APPS[a].pitch}`);
  const tools = [...(BOOKING_HIGHLIGHTS[slug] ? [['calendar', 'Bookings', `${BOOKING_HIGHLIGHTS[slug]}.`]] : []), ...p.apps.map((a) => [APP_ICON[a] || 'today', APPS[a].label, APPS[a].pitch])];
  const sign = campaign.sign.toLowerCase().replace(/\b\w/g, (x) => x.toUpperCase());
  return (
    <div className="landing">
      <section className="hero-dark split">
        <div className="wrap wide split-in">
          <div className="split-copy">
            <nav className="crumb" aria-label="Breadcrumb"><Link to="/industries">Industries</Link><span aria-hidden="true">/</span>{group && <><span>{group.name}</span><span aria-hidden="true">/</span></>}<span aria-current="page">{p.name}</span></nav>
            <h1>{campaign.headline}</h1>
            <p className="lede">{BRAND.name} for {lower(p.name)}. {p.headline} A ranked list every morning, with the message already written.</p>
            <ul className="ticks">{productFacts(slug).slice(0, 3).map(([k, v]) => <li key={k}><Icon n="check" size={18} /><span><b>{k}:</b> {v}</span></li>)}</ul>
            <div className="actions"><Link to={`/signup?industry=${slug}`} className="btn">Start free trial</Link><a href="#try" className="btn ghost-light">Try the app here</a></div>
            <p className="under">{DEFAULT_PRICING.trialDays}-day free trial, no card. Then from {money(DEFAULT_PRICING.plans.starter.inr)} per user per month.</p>
          </div>
          <Scene3D key={slug} slug={slug} />
        </div>
      </section>

      <section className="block cream dots" id="try">
        <div className="wrap wide framed">
          <Eyebrow>Try the {lower(p.name)} edition</Eyebrow>
          <h2 className="center">Run {sign} for a minute</h2>
          <p className="lede center">The working app with invented customers. Every tab works, and they affect each other: send a reminder, take a bill, book a slot, then open Reports.</p>
          <Sandbox slug={slug} />
        </div>
      </section>

      <section className="block">
        <div className="wrap framed">
          <Eyebrow>Specialist tools</Eyebrow>
          <h2>Made for the way {lower(p.name)} work</h2>
          <p className="lede">Everything in the core, plus the tools this edition switches on.</p>
          <div className="tools">
            {tools.map(([i, h, t]) => <article key={h}><span className="feature-icon"><Icon n={i} /></span><h3>{h}</h3><p>{t}</p></article>)}
            <article><span className="feature-icon"><Icon n="today" /></span><h3>Today’s list</h3><p>Dues, follow-ups and dated work ranked each morning, with WhatsApp messages in English or Hindi.</p></article>
            <article><span className="feature-icon"><Icon n="bill" /></span><h3>Quotes, invoices and UPI</h3><p>Quotations clients accept from a link, GST invoices and a UPI code that pays you directly.</p></article>
          </div>
        </div>
      </section>

      {HIGHLIGHTS[slug] && (
        <section className="block cream">
          <div className="wrap problems">
            <div><h2>What the {lower(p.name)} edition does that a general CRM does not.</h2></div>
            <ul>{HIGHLIGHTS[slug].map((x) => <li key={x}><Icon n="check" size={18} />{x}</li>)}</ul>
          </div>
        </section>
      )}

      <section className="block tint">
        <div className="wrap glance">
          <div><h2>The {lower(p.name)} edition at a glance</h2><Facts rows={productFacts(slug)} /></div>
          <div><h3>India in numbers</h3><Market /></div>
        </div>
      </section>

      <section className="block">
        <div className="wrap problems">
          <div><h2>The problems it is built to fix.</h2></div>
          <ul>{p.pains.map((x) => <li key={x}><Icon n="check" size={18} />{x}</li>)}</ul>
        </div>
      </section>

      <HowItWorks />

      <section className="block">
        <div className="wrap">
          <h2>Your first month</h2>
          <ol className="steps">{PLAYBOOK.map(([when, what]) => <li key={when}><b>{when}</b><span>{what}</span></li>)}</ol>
        </div>
      </section>

      <section className="block tint">
        <div className="wrap">
          <h2>Ready on day one</h2>
          <p className="lede">Your pipeline: {p.stages.map((s) => s.replace(/-/g, ' ')).join(', ')}.</p>
          <ul className="chips">{industryModules(slug).map((d) => <li key={d.label}>{d.label}</li>)}</ul>
        </div>
      </section>

      <section className="block">
        <div className="wrap narrow">
          <h2>Questions from {lower(p.name)}</h2>
          <Faq items={faqFor(p, apps)} />
        </div>
      </section>

      <section className="block tint" id="setup">
        <div className="wrap setup">
          <div>
            <h2>Want it set up with you?</h2>
            <p className="lede">Leave your details and we will help bring your customer list across.</p>
            <h3 className="share-h">Know someone who needs this?</h3>
            <Share text={campaign.share} path={`/industries/${slug}`} />
          </div>
          <div className="form-card">{form}</div>
        </div>
      </section>
      {cta}
    </div>
  );
}

export function RolePage({ role, cta }) {
  const r = ROLES[role];
  return (
    <>
      <section className="hero"><div className="wrap">
        <nav className="crumb" aria-label="Breadcrumb"><Link to="/for">For your team</Link><span aria-hidden="true">/</span><span aria-current="page">{r.name}</span></nav>
        <h1>{r.headline}</h1>
        <p className="lede">{r.line}</p>
        <div className="actions"><Link to="/signup" className="btn big">Start free</Link><Link to="/industries" className="btn ghost big">Choose your industry</Link></div>
      </div></section>
      <section className="block"><div className="wrap"><h2>What you get</h2><ul className="ticks big">{r.points.map((x) => <li key={x}><Icon n="check" size={20} />{x}</li>)}</ul></div></section>
      <section className="block tint"><div className="wrap"><h2>Share with your team</h2><Share text={`${r.headline} ${BRAND.name} for ${r.name.toLowerCase()}:`} path={`/for/${role}`} /></div></section>
      {cta}
    </>
  );
}

export function Roles({ cta }) {
  return (
    <>
      <section className="hero"><div className="wrap"><h1>Everyone sees their own next move.</h1><p className="lede">Five roles, each with its own list and its own view of the business.</p>
        <div className="role-grid">{Object.entries(ROLES).map(([k, r]) => <Link key={k} to={`/for/${k}`}><h3>{r.name}</h3><p>{r.line}</p></Link>)}</div>
        <p className="fine">Or <Link to="/industries">choose your industry</Link>, all {INDUSTRY_LIST.length} editions.</p>
      </div></section>
      {cta}
    </>
  );
}

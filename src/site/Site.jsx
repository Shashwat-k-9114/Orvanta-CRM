// Public website: marketing, industry pages, pricing, sign-up, enquiry forms and client documents.
import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { BRAND, hasEmail } from '../../shared/brand.js';
import { INDUSTRIES, INDUSTRY_LIST } from '../../shared/industries.js';
import { DEFAULT_PRICING, quotePrice, money, FEATURE_LABELS } from '../../shared/pricing.js';
import { call, LeadForm, PublicForm, Auth, Forgot, Reset, Verify, Share } from './Account';
import Landing, { CountryPicker, startingPrice } from './Landing';
import { siteRegion, useVisitor } from './visitor';
import { linesFor } from '../../shared/worldtext.js';
import { tradeName } from '../../shared/localise.js';
import ReminderTool from './ReminderTool';
import { IndustryCampaign, RolePage, Roles, IndustryDirectory } from './Campaign';
import { ROLES, GROUPS } from '../../shared/campaigns.js';
import { Icon } from './Icons';
import { FEATURES, FAQS, PRIVACY, TERMS, pageModel } from '../../shared/site.js';

function usePricing() {
  const [pricing, setPricing] = useState(DEFAULT_PRICING);
  useEffect(() => { call('public/pricing').then(setPricing).catch(() => {}); }, []);
  return pricing;
}

const PRODUCT_MENU = [
  ['today', 'Today’s list', 'What to do next, ranked each morning', '/features'],
  ['bill', 'Billing', 'Bills, quotations, invoices and payment codes', '/features'],
  ['pipeline', 'Leads and pipeline', 'Enquiries through to won, in your stages', '/features'],
  ['stock', 'Stock and suppliers', 'Reorders, purchase orders and barcodes', '/features'],
  ['map', 'Field sales', 'Visit plans, check-ins and targets', '/industries/fieldsales'],
  ['chat', 'Free reminder writer', 'A polite payment reminder in seconds', '/tools/payment-reminder'],
];

function Menu({ id, label, open, setOpen, children, wide }) {
  const on = open === id;
  return (
    <div className={`menu${on ? ' on' : ''}`} onMouseEnter={() => setOpen(id)} onMouseLeave={() => setOpen(null)}>
      <button type="button" aria-expanded={on} aria-controls={`menu-${id}`} onClick={() => setOpen(on ? null : id)}>{label}<Icon n="chevron" size={16} /></button>
      <div id={`menu-${id}`} className={`menu-panel${wide ? ' wide' : ''}`} hidden={!on}>{children}</div>
    </div>
  );
}

function Chrome({ children }) {
  const [drawer, setDrawer] = useState(false);
  const [open, setOpen] = useState(null);
  const { pathname } = useLocation();
  const visitor = useVisitor();
  const [top, setTop] = useState(true);
  useEffect(() => {
    const check = () => setTop(window.scrollY < 24);
    check();
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, [pathname]);
  useEffect(() => {
    setDrawer(false);
    setOpen(null);
    window.scrollTo(0, 0);
    const model = pageModel(pathname);
    document.title = model.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', model.description);
  }, [pathname]);
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') { setOpen(null); setDrawer(false); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return (
    <div dir="ltr" lang="en">
      <a href="#main" className="skip">Skip to content</a>
      <header className={`nav${!top ? ' scrolled' : ''}`}>
        <div className="nav-in">
          <Link to="/" className="logo"><img src="/icon.svg" alt="" width="28" height="28" />{BRAND.name}</Link>
          <nav className={`nav-main${drawer ? ' open' : ''}`} aria-label="Main">
            <Menu id="product" label="Product" open={open} setOpen={setOpen}>
              <ul className="menu-list">{PRODUCT_MENU.map(([i, t, d, to]) => <li key={t}><Link to={to}><Icon n={i} /><span><b>{t}</b><small>{d}</small></span></Link></li>)}</ul>
            </Menu>
            <Menu id="industries" label="Industries" open={open} setOpen={setOpen} wide>
              <div className="menu-groups">
                {GROUPS.map((g) => <div key={g.key}><h4>{g.name}</h4>{g.slugs.map((s) => <Link key={s} to={`/industries/${s}`}>{tradeName(INDUSTRIES[s], visitor)}</Link>)}</div>)}
              </div>
              <Link to="/industries" className="menu-foot">All {INDUSTRY_LIST.length} editions</Link>
            </Menu>
            <Menu id="teams" label="Teams" open={open} setOpen={setOpen}>
              <ul className="menu-list">{Object.entries(ROLES).map(([k, r]) => <li key={k}><Link to={`/for/${k}`}><Icon n="users" /><span><b>{r.name}</b><small>{r.line}</small></span></Link></li>)}</ul>
            </Menu>
            <NavLink to="/pricing" className="nav-link">Pricing</NavLink>
            <NavLink to="/security" className="nav-link">Security</NavLink>
            <div className="nav-cta">
              <CountryPicker />
              <Link to="/login" className="nav-link">Sign in</Link>
              <Link to="/signup" className="btn">Start free</Link>
            </div>
          </nav>
          <Link to="/signup" className="btn nav-quick">Start free</Link>
          <button type="button" className="burger" aria-label={drawer ? 'Close menu' : 'Open menu'} aria-expanded={drawer} onClick={() => setDrawer(!drawer)}><Icon n={drawer ? 'close' : 'menu'} size={24} /></button>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="foot">
        <div className="foot-in">
          <div className="foot-brand"><Link to="/" className="logo"><img src="/icon.svg" alt="" width="26" height="26" />{BRAND.name}</Link><p>The CRM that tells your team what to do next. </p><CountryPicker /><Link to="/signup" className="btn">Start free</Link></div>
          <div><h3>Product</h3><Link to="/features">Features</Link><Link to="/pricing">Pricing</Link><Link to="/security">Security</Link><Link to="/tools/payment-reminder">Free reminder writer</Link></div>
          {GROUPS.slice(0, 3).map((g) => <div key={g.key}><h3>{g.name}</h3>{g.slugs.map((s) => <Link key={s} to={`/industries/${s}`}>{INDUSTRIES[s].name}</Link>)}</div>)}
          <div><h3>Company</h3><Link to="/contact">Contact</Link><Link to="/for">For your team</Link><Link to="/industries">All industries</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link>{hasEmail() && <a href={`mailto:${BRAND.email}`}>{BRAND.email}</a>}</div>
        </div>
        <p className="foot-base">© {new Date().getFullYear()} {BRAND.name}. {visitor.india ? 'Prices in Indian rupees.' : 'Prices in US dollars.'}</p>
      </footer>
    </div>
  );
}

const Section = ({ title, lede, children, tone }) => (
  <section className={`block ${tone || ''}`}>
    <div className="wrap">
      {title && <h2>{title}</h2>}
      {lede && <p className="lede">{lede}</p>}
      {children}
    </div>
  </section>
);

const FeatureGrid = () => <div className="tools">{linesFor(FEATURES, useVisitor()).map(([h, p]) => <article key={h}><h3>{h}</h3><p>{p}</p></article>)}</div>;
const Faq = () => <div className="faq">{faqs(useVisitor()).map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>;
/** Questions about price and tax are answered for the visitor's country. */
function faqs(visitor) {
  if (visitor.india) return FAQS;
  const { starter, business } = DEFAULT_PRICING.plans;
  return [
    ['How much does it cost?', `Plans start at ${startingPrice(visitor)} per person per month, billed yearly. Each person brings ${starter.storageGbPerUser} to ${business.storageGbPerUser} GB of storage. Teams of ten or more pay less per person.`],
    ['Which countries does it work in?', `Your country sets the currency, tax name, tax number, dates and phone numbers. Screens are in English, Hindi, Spanish, French, German, Portuguese and Arabic.`],
    ['Does it file my tax return?', 'No. It prepares a report of the tax you collected, by rate, with every invoice behind it, for you or your accountant to file.'],
    ['Does it take payments?', 'Invoices and bills can carry a scan-to-pay code for your own Stripe, PayPal or other payment page. The money goes straight to you, and you mark the bill paid.'],
    ...FAQS.filter(([q, a]) => !/cost|GST|payments|industries/i.test(q) && linesFor([q + a], visitor).length),
  ];
}
const Cta = () => (
  <section className="cta">
    <div className="wrap cta-in">
      <div><h2>Your move.</h2><p>{DEFAULT_PRICING.trialDays} days free, no card.</p></div>
      <div className="actions"><Link to="/signup" className="btn big">Start free</Link><Link to="/contact" className="btn ghost-light big">Talk to us</Link></div>
    </div>
  </section>
);

function Industries() {
  return (<><Section title="Find your trade." lede="Each edition comes with its own words, stages and tools. Pick yours to see a morning in it."><IndustryDirectory /></Section><Cta /></>);
}

function Industry() {
  const { slug } = useParams();
  if (!Object.hasOwn(INDUSTRIES, slug)) return <NotFound />;
  return <IndustryCampaign key={slug} slug={slug} cta={<Cta />} form={<LeadForm path="public/lead" />} />;
}

function ForRole() {
  const { role } = useParams();
  return Object.hasOwn(ROLES, role) ? <RolePage role={role} cta={<Cta />} /> : <NotFound />;
}

function Pricing() {
  const pricing = usePricing();
  const [seats, setSeats] = useState(5);
  const [cycle, setCycle] = useState('annual');
  const visitor = useVisitor();
  const currency = visitor.india ? 'inr' : 'usd';
  return (
    <>
      <Section title="Pay per person, not per feature." lede="Move the slider to see your price. Bigger teams pay less per person.">
        <div className="calc">
          <label>Team size: <b>{seats}</b><input type="range" min="1" max="100" value={seats} onChange={(e) => setSeats(Number(e.target.value))} /></label>
          <div className="toggle">{[['annual', 'Annual'], ['monthly', 'Monthly']].map(([v, l]) => <button key={v} aria-pressed={cycle === v} onClick={() => setCycle(v)}>{l}</button>)}</div>
          <CountryPicker />
        </div>
        <div className="plans">
          {Object.entries(pricing.plans).map(([key, p]) => {
            const q = quotePrice(pricing, { plan: key, seats, cycle, currency });
            const tooMany = seats > p.maxUsers;
            return (
              <article key={key} className={`plan${p.popular ? ' popular' : ''}`}>
                <h3>{p.name}</h3>
                <p>{p.blurb}</p>
                <div className="price">{money(q.perUserMonth, currency)}<small>/user/month</small></div>
                <p className="total">{tooMany ? `Up to ${p.maxUsers} users` : `${money(q.subtotal, currency)} per ${cycle === 'annual' ? 'year' : 'month'}${currency === 'inr' ? ' + GST' : ''}${q.volumePct ? `, ${q.volumePct}% off` : ''}`}</p>
                <ul>
                  <li>{p.storageGbPerUser} GB storage per user ({seats * p.storageGbPerUser} GB for {seats})</li>
                  <li>{p.recordsPerUser.toLocaleString(visitor.locale)} records per user</li>
                  <li>All industry modules</li>
                  {p.features.filter((f) => visitor.india || f !== 'tally').map((f) => <li key={f}>{f === 'gst' && !visitor.india ? 'Tax report for your accountant' : FEATURE_LABELS[f]}</li>)}
                </ul>
                <Link to={tooMany ? '/contact' : '/signup'} className={`btn${p.popular ? '' : ' ghost'}`}>{tooMany ? 'Talk to us' : `Try ${p.name} free`}</Link>
              </article>
            );
          })}
        </div>
        <p className="fine">More than {pricing.plans.business.maxUsers.toLocaleString(visitor.locale)} users, or need something bespoke? <Link to="/contact">Talk to us</Link>. Extra storage: {money(pricing.storage[currency], currency)} per GB per month. {currency === 'inr' ? 'Prices exclude 18% GST.' : 'Your own country’s taxes may apply.'} Every plan starts with a {pricing.trialDays}-day free trial.</p>
      </Section>
      <Section tone="soft" title="Questions, answered."><Faq /></Section>
      <Cta />
    </>
  );
}

const Doc = ({ title, sections }) => (
  <Section title={title}><div className="prose">{sections.map(([h, p]) => <div key={h}><h3>{h}</h3><p>{p}</p></div>)}</div></Section>
);

function NotFound() {
  return <Section title="Page not found" lede="That page does not exist."><Link to="/" className="btn">Home</Link></Section>;
}

export default function Site() {
  siteRegion();
  const page = (el) => <Chrome>{el}</Chrome>;
  return (
    <Routes>
      <Route path="/" element={page(<Landing faq={<Faq />} cta={<Cta />} />)} />
      <Route path="/features" element={page(<><Section title="Everything it does."><FeatureGrid /></Section><Cta /></>)} />
      <Route path="/industries" element={page(<Industries />)} />
      <Route path="/industries/:slug" element={page(<Industry />)} />
      <Route path="/pricing" element={page(<Pricing />)} />
      <Route path="/tools/payment-reminder" element={page(<ReminderTool />)} />
      <Route path="/for" element={page(<Roles cta={<Cta />} />)} />
      <Route path="/for/:role" element={page(<ForRole />)} />
      <Route path="/security" element={page(<Doc title="Security" sections={pageModel('/security').blocks.filter(([t]) => t !== 'h1').reduce((out, [t, v]) => (t === 'h2' ? [...out, [v, '']] : [...out.slice(0, -1), [out.at(-1)[0], v]]), [])} />)} />
      <Route path="/privacy" element={page(<Doc title="Privacy policy" sections={PRIVACY} />)} />
      <Route path="/terms" element={page(<Doc title="Terms of service" sections={TERMS} />)} />
      <Route path="/contact" element={page(<Section title="Tell us about your business."><LeadForm path="public/lead" /></Section>)} />
      <Route path="/login" element={<Auth mode="login" />} />
      <Route path="/signup" element={<Auth mode="signup" />} />
      <Route path="/setup" element={<Auth mode="setup" />} />
      <Route path="/forgot" element={<Forgot />} />
      <Route path="/reset" element={<Reset />} />
      <Route path="/verify" element={<Verify />} />
      <Route path="/f/:key" element={<PublicForm />} />
      <Route path="/share/:token" element={<Share />} />
      <Route path="*" element={page(<NotFound />)} />
    </Routes>
  );
}

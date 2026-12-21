// Public website: marketing, industry pages, pricing, sign-up, enquiry forms and client documents.
import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { BRAND, hasEmail } from '../../shared/brand.js';
import { INDUSTRIES, INDUSTRY_LIST } from '../../shared/industries.js';
import { DEFAULT_PRICING, quotePrice, money, FEATURE_LABELS } from '../../shared/pricing.js';
import UpiQr from '../UpiQr';
import Landing from './Landing';
import ReminderTool from './ReminderTool';
import { IndustryCampaign, RolePage, Roles, IndustryDirectory } from './Campaign';
import { ROLES, GROUPS } from '../../shared/campaigns.js';
import { Icon } from './Icons';
import { FEATURES, FAQS, PRIVACY, TERMS, pageModel } from '../../shared/site.js';

async function call(path, body) {
  const res = await fetch(`/api/${path}`, body ? { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'same-origin' });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error || 'Something went wrong. Please try again.');
  return data;
}

function usePricing() {
  const [pricing, setPricing] = useState(DEFAULT_PRICING);
  useEffect(() => { call('public/pricing').then(setPricing).catch(() => {}); }, []);
  return pricing;
}

const PRODUCT_MENU = [
  ['today', 'Today’s list', 'What to do next, ranked each morning', '/features'],
  ['bill', 'Billing and UPI', 'Bills, quotations, invoices and payment codes', '/features'],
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
  const darkHero = pathname === '/' || /^\/industries\/[a-z]+$/.test(pathname);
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
    <>
      <a href="#main" className="skip">Skip to content</a>
      <div className="announce"><span>New: write a polite payment reminder in English or Hindi, free.</span><Link to="/tools/payment-reminder">Try it</Link></div>
      <header className={`nav${darkHero && top && !drawer ? ' on-dark' : ''}`}>
        <div className="nav-in">
          <Link to="/" className="logo"><img src="/icon.svg" alt="" width="28" height="28" />{BRAND.name}</Link>
          <nav className={`nav-main${drawer ? ' open' : ''}`} aria-label="Main">
            <Menu id="product" label="Product" open={open} setOpen={setOpen}>
              <ul className="menu-list">{PRODUCT_MENU.map(([i, t, d, to]) => <li key={t}><Link to={to}><Icon n={i} /><span><b>{t}</b><small>{d}</small></span></Link></li>)}</ul>
            </Menu>
            <Menu id="industries" label="Industries" open={open} setOpen={setOpen} wide>
              <div className="menu-groups">
                {GROUPS.map((g) => <div key={g.key}><h4>{g.name}</h4>{g.slugs.map((s) => <Link key={s} to={`/industries/${s}`}>{INDUSTRIES[s].name}</Link>)}</div>)}
              </div>
              <Link to="/industries" className="menu-foot">All {INDUSTRY_LIST.length} editions</Link>
            </Menu>
            <Menu id="teams" label="Teams" open={open} setOpen={setOpen}>
              <ul className="menu-list">{Object.entries(ROLES).map(([k, r]) => <li key={k}><Link to={`/for/${k}`}><Icon n="users" /><span><b>{r.name}</b><small>{r.line}</small></span></Link></li>)}</ul>
            </Menu>
            <NavLink to="/pricing" className="nav-link">Pricing</NavLink>
            <NavLink to="/security" className="nav-link">Security</NavLink>
            <div className="nav-cta">
              <Link to="/login" className="nav-link">Sign in</Link>
              <Link to="/contact" className="btn ghost">Book a demo</Link>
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
          <div className="foot-brand"><Link to="/" className="logo"><img src="/icon.svg" alt="" width="26" height="26" />{BRAND.name}</Link><p>The CRM that tells your team what to do next. Made for Indian businesses.</p><Link to="/signup" className="btn">Start free</Link></div>
          <div><h3>Product</h3><Link to="/features">Features</Link><Link to="/pricing">Pricing</Link><Link to="/security">Security</Link><Link to="/tools/payment-reminder">Free reminder writer</Link></div>
          {GROUPS.slice(0, 3).map((g) => <div key={g.key}><h3>{g.name}</h3>{g.slugs.map((s) => <Link key={s} to={`/industries/${s}`}>{INDUSTRIES[s].name}</Link>)}</div>)}
          <div><h3>Company</h3><Link to="/contact">Contact</Link><Link to="/for">For your team</Link><Link to="/industries">All industries</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link>{hasEmail() && <a href={`mailto:${BRAND.email}`}>{BRAND.email}</a>}</div>
        </div>
        <p className="foot-base">© {new Date().getFullYear()} {BRAND.name}. Prices in Indian rupees.</p>
      </footer>
    </>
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

const FeatureGrid = () => <div className="tools">{FEATURES.map(([h, p]) => <article key={h}><h3>{h}</h3><p>{p}</p></article>)}</div>;
const Faq = () => <div className="faq">{FAQS.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>;
const Cta = () => (
  <section className="cta">
    <div className="wrap cta-in">
      <div><h2>Your move.</h2><p>Tomorrow morning, open a ranked list instead of a notebook. {DEFAULT_PRICING.trialDays} days of everything in Growth, free, no card. Then pay per user.</p></div>
      <div className="actions"><Link to="/signup" className="btn big">Start your free trial</Link><Link to="/contact" className="btn ghost-light big">Talk to sales</Link></div>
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
  const [currency, setCurrency] = useState('inr');
  return (
    <>
      <Section title="Pay per person, not per feature." lede="Move the slider to see your price. Bigger teams pay less per person.">
        <div className="calc">
          <label>Team size: <b>{seats}</b><input type="range" min="1" max="100" value={seats} onChange={(e) => setSeats(Number(e.target.value))} /></label>
          <div className="toggle">{[['annual', 'Annual'], ['monthly', 'Monthly']].map(([v, l]) => <button key={v} aria-pressed={cycle === v} onClick={() => setCycle(v)}>{l}</button>)}</div>
          <div className="toggle">{[['inr', '₹ INR'], ['usd', '$ USD']].map(([v, l]) => <button key={v} aria-pressed={currency === v} onClick={() => setCurrency(v)}>{l}</button>)}</div>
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
                  <li>{p.recordsPerUser.toLocaleString('en-IN')} records per user</li>
                  <li>All industry modules</li>
                  {p.features.map((f) => <li key={f}>{FEATURE_LABELS[f]}</li>)}
                </ul>
                <Link to={tooMany ? '/contact' : '/signup'} className={`btn${p.popular ? '' : ' ghost'}`}>{tooMany ? 'Talk to us' : `Try ${p.name} free`}</Link>
              </article>
            );
          })}
        </div>
        <p className="fine">More than {pricing.plans.business.maxUsers.toLocaleString('en-IN')} users, or need something bespoke? <Link to="/contact">Talk to us</Link>. Extra storage: {money(pricing.storage[currency], currency)} per GB per month. {currency === 'inr' ? 'Prices exclude 18% GST.' : 'Customers outside India pay no GST.'} Every plan starts with a {pricing.trialDays}-day free trial.</p>
      </Section>
      <Section tone="soft" title="Questions, answered."><Faq /></Section>
      <Cta />
    </>
  );
}

const Doc = ({ title, sections }) => (
  <Section title={title}><div className="prose">{sections.map(([h, p]) => <div key={h}><h3>{h}</h3><p>{p}</p></div>)}</div></Section>
);

function useSubmit(action) {
  const [state, setState] = useState({ busy: false, error: '', done: false });
  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true, error: '', done: false });
    const form = Object.fromEntries(new FormData(e.target));
    try { await action(form); setState({ busy: false, error: '', done: true }); } catch (err) { setState({ busy: false, error: err.message, done: false }); }
  };
  return [state, submit];
}

const Input = ({ label, ...props }) => <label>{label}<input {...props} /></label>;

function LeadForm({ path }) {
  const [state, submit] = useSubmit((form) => call(path, form));
  if (state.done) return <p className="ok" role="status">Thank you. We will be in touch shortly.</p>;
  return (
    <form className="form" onSubmit={submit}>
      <Input label="Your name" name="name" required autoComplete="name" />
      <Input label="Phone" name="phone" type="tel" autoComplete="tel" />
      <Input label="Email" name="email" type="email" autoComplete="email" />
      <Input label="Business (optional)" name="company" autoComplete="organization" />
      <label>How can we help?<textarea name="message" rows="4" /></label>
      <input className="hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      {state.error && <p className="err" role="alert">{state.error}</p>}
      <button className="btn big" disabled={state.busy}>{state.busy ? 'Sending…' : 'Send'}</button>
    </form>
  );
}

function PublicForm() {
  const { key } = useParams();
  const [name, setName] = useState('');
  const [missing, setMissing] = useState(false);
  useEffect(() => { call(`public/lead/${key}`).then((d) => setName(d.name)).catch(() => setMissing(true)); }, [key]);
  if (missing) return <NotFound />;
  return <main className="auth"><div className="panel"><h1>{name || 'Enquiry'}</h1><p>Send us your enquiry.</p><LeadForm path={`public/lead/${key}`} /></div></main>;
}

function Auth({ mode }) {
  const [params] = useSearchParams();
  const [needCode, setNeedCode] = useState(false);
  const [show, setShow] = useState(false);
  const [state, submit] = useSubmit(async ({ confirm, ...form }) => {
    if (mode !== 'login' && confirm !== form.password) throw new Error('The two passwords do not match. Type the same password in both boxes.');
    const out = await call(`auth/${mode}`, { ...form, acceptTerms: form.acceptTerms === 'on' });
    if (out?.needCode) { setNeedCode(true); return; }
    window.location.assign('/app');
  });
  const signup = mode !== 'login';
  const title = { login: 'Welcome back', signup: 'Start your free trial', setup: 'Set up your platform' }[mode];
  return (
    <main className="auth">
      <div className="panel">
        <Link to="/" className="logo"><img src="/icon.svg" alt="" width="30" height="30" />{BRAND.name}</Link>
        <h1>{title}</h1>
        <form className="form" onSubmit={submit}>
          {mode === 'setup' && <Input label="Setup token" name="setupToken" type="password" required />}
          {signup && <Input label={mode === 'setup' ? 'Your company name' : 'Business name'} name="company" required autoComplete="organization" />}
          {mode === 'signup' && <label>Industry<select name="industry" defaultValue={INDUSTRIES[params.get('industry')] ? params.get('industry') : 'general'}>{INDUSTRY_LIST.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}</select></label>}
          {signup && <Input label="Your name" name="name" required autoComplete="name" />}
          {mode === 'signup' && <Input label="Phone (optional)" name="phone" type="tel" autoComplete="tel" />}
          <Input label="Email" name="email" type="email" required autoComplete="username" />
          <Input label={signup ? 'Password (10+ characters)' : 'Password'} name="password" type={show ? 'text' : 'password'} required minLength={signup ? 10 : undefined} autoComplete={signup ? 'new-password' : 'current-password'} />
          {signup && <Input label="Type the password again" name="confirm" type={show ? 'text' : 'password'} required minLength={10} autoComplete="new-password" onPaste={(e) => e.preventDefault()} title="Type it again to make sure there is no typo" />}
          <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> <span>Show password</span></label>
          {needCode && <Input label="6-digit code from your authenticator app (or a recovery code)" name="code" required autoComplete="one-time-code" inputMode="numeric" autoFocus />}
          {mode === 'signup' && <label className="check"><input type="checkbox" name="acceptTerms" required /> <span>I accept the <Link to="/terms">terms</Link> and <Link to="/privacy">privacy policy</Link></span></label>}
          {mode === 'signup' && <input className="hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />}
          {state.error && <p className="err" role="alert">{state.error}</p>}
          <button className="btn big" disabled={state.busy}>{state.busy ? 'Please wait…' : signup ? 'Create account' : needCode ? 'Verify and sign in' : 'Sign in'}</button>
        </form>
        {mode === 'login' && <p>New here? <Link to="/signup">Start free</Link></p>}
        {mode === 'login' && <p><Link to="/forgot">Forgot your password?</Link></p>}
        {mode === 'signup' && <p>Already with us? <Link to="/login">Sign in</Link></p>}
      </div>
    </main>
  );
}

function Forgot() {
  const [sent, setSent] = useState(null);
  const [state, submit] = useSubmit(async (form) => setSent(await call('auth/forgot', form)));
  return (
    <main className="auth"><div className="panel">
      <Link to="/" className="logo"><img src="/icon.svg" alt="" width="30" height="30" />{BRAND.name}</Link>
      <h1>Reset your password</h1>
      {sent ? (sent.email
        ? <p className="ok" role="status">If that email has an account, a reset link is on its way. It works for one hour.</p>
        : <p className="ok" role="status">Staff: ask your business owner to reset it under Team. Owners: <Link to="/contact">contact us</Link> and we will verify you.</p>)
        : (
          <form className="form" onSubmit={submit}>
            <Input label="Email" name="email" type="email" required autoComplete="username" />
            {state.error && <p className="err" role="alert">{state.error}</p>}
            <button className="btn big" disabled={state.busy}>{state.busy ? 'Please wait…' : 'Email me a reset link'}</button>
          </form>
        )}
      <p><Link to="/login">Back to sign in</Link></p>
    </div></main>
  );
}

function Reset() {
  const [params] = useSearchParams();
  const [state, submit] = useSubmit((form) => call('auth/reset', { token: params.get('token'), password: form.password }));
  return (
    <main className="auth"><div className="panel">
      <Link to="/" className="logo"><img src="/icon.svg" alt="" width="30" height="30" />{BRAND.name}</Link>
      <h1>Choose a new password</h1>
      {state.done ? <p className="ok" role="status">Password changed. <Link to="/login">Sign in</Link></p> : (
        <form className="form" onSubmit={submit}>
          <Input label="New password (10+ characters)" name="password" type="password" required minLength={10} autoComplete="new-password" />
          {state.error && <p className="err" role="alert">{state.error}</p>}
          <button className="btn big" disabled={state.busy}>{state.busy ? 'Please wait…' : 'Save new password'}</button>
        </form>
      )}
    </div></main>
  );
}

function Verify() {
  const [params] = useSearchParams();
  const [state, setState] = useState({ busy: true });
  useEffect(() => {
    call('auth/verify', { token: params.get('token') }).then(() => setState({ done: true })).catch((e) => setState({ error: e.message }));
  }, [params]);
  return (
    <main className="auth"><div className="panel">
      <Link to="/" className="logo"><img src="/icon.svg" alt="" width="30" height="30" />{BRAND.name}</Link>
      <h1>Confirm your email</h1>
      {state.busy && <p>Checking your link…</p>}
      {state.done && <p className="ok" role="status">Thank you, your email is confirmed. <Link to="/app">Open Orvanta</Link></p>}
      {state.error && <p className="err" role="alert">{state.error}</p>}
    </div></main>
  );
}

function Share() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [round, setRound] = useState(0);
  useEffect(() => { call(`public/share/${token}`).then(setData).catch((e) => setError(e.message)); }, [token, round]);
  const [state, submit] = useSubmit(async (form) => { await call(`public/share/${token}/accept`, form); setRound((r) => r + 1); });
  if (error) return <main className="auth"><div className="panel"><h1>{error}</h1></div></main>;
  if (!data) return <p className="loading">Loading…</p>;
  const { doc, client, seller, type } = data;
  const rs = (v) => '₹' + Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const heading = type === 'quotations' ? 'Quotation' : doc.docType === 'tax-invoice' ? 'Tax invoice' : 'Proforma invoice';
  return (
    <main className="paper-bg">
      <article className="paper">
        <header>
          <div>{seller.logo && <img src={seller.logo} alt="" className="paper-logo" />}<h2>{seller.legalName || seller.name}</h2><p>{[seller.address, seller.phone, seller.email, seller.gstin && `GSTIN ${seller.gstin}`].filter(Boolean).join(', ')}</p></div>
          <div className="right"><h1 style={{ color: seller.color }}>{heading}</h1><p>{doc.number}<br />{doc.date}{doc.validUntil && <>Valid until {doc.validUntil}</>}</p></div>
        </header>
        {client && <p>For <b>{client.name}</b>{client.company ? `, ${client.company}` : ''}{client.address ? `, ${client.address}` : ''}</p>}
        {doc.title && <h3>{doc.title}</h3>}
        <table>
          <thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
          <tbody>{doc.items.map((i, n) => <tr key={n}><td>{i.desc}</td><td>{i.qty}</td><td>{rs(i.price)}</td><td>{rs(i.qty * i.price)}</td></tr>)}</tbody>
        </table>
        <dl>
          {[['Subtotal', doc.totals.subtotal], [doc.totals.discountPct ? `Discount (${doc.totals.discountPct}%)` : 'Discount', -doc.totals.discount], ['CGST', doc.totals.cgst], ['SGST', doc.totals.sgst], ['IGST', doc.totals.igst], ['Round off', doc.totals.roundOff]].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{rs(v)}</dd></div>)}
          <div className="grand"><dt>Total</dt><dd>{rs(doc.totals.total)}</dd></div>
        </dl>
        {(seller.upiId || seller.bankDetails) && <p>Pay to: {[seller.upiId, seller.bankDetails].filter(Boolean).join(', ')}</p>}
        {doc.status !== 'paid' && doc.status !== 'cancelled' && type === 'invoices' && <UpiQr upiId={seller.upiId} name={seller.legalName || seller.name} amount={doc.totals.total} note={doc.number} />}
        {doc.terms && <><h3>Terms</h3><p className="pre">{doc.terms}</p></>}
        {doc.notes && <p className="pre">{doc.notes}</p>}
        <p className="made">Made with <Link to="/">{BRAND.name}</Link></p>
        <div className="noprint">
          <button className="btn ghost" onClick={() => window.print()}>Print / save PDF</button>
          {type === 'quotations' && (doc.status === 'accepted'
            ? <p className="ok">Accepted{doc.acceptedBy ? ` by ${doc.acceptedBy}` : ''}.</p>
            : ['draft', 'sent'].includes(doc.status) && (
              <form className="form" onSubmit={submit}>
                <Input label="Type your name to accept" name="name" required />
                {state.error && <p className="err">{state.error}</p>}
                <button className="btn" disabled={state.busy}>Accept quotation</button>
              </form>
            ))}
        </div>
      </article>
    </main>
  );
}

function NotFound() {
  return <Section title="Page not found" lede="That page does not exist."><Link to="/" className="btn">Home</Link></Section>;
}

export default function Site() {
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

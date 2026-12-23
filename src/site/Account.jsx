// Sign-up, sign-in and the pages a business's own customers see: enquiry form, quotation and invoice.
// These are translated like the app itself.
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { BRAND } from '../../shared/brand.js';
import { INDUSTRIES, INDUSTRY_LIST } from '../../shared/industries.js';
import { COUNTRIES, countryList, formatMoney, regionOf } from '../../shared/region.js';
import { tradeName } from '../../shared/localise.js';
import { __t, LANGUAGES, sentence, useLang } from '../i18n/index.js';
import { useVisitor } from './visitor';
import PayQr from '../PayQr';

export async function call(path, body) {
  const res = await fetch(`/api/${path}`, body ? { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'same-origin' });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error ? sentence(data.error) : 'Something went wrong. Please try again.');
  return data;
}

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

const Input = ({ label, ...props }) => <label>{__t(label)}<input autoComplete="off" {...props} /></label>;

const Logo = () => <Link to="/" className="logo"><img src="/icon.svg" alt="" width="30" height="30" />{BRAND.name}</Link>;

/** Language for these pages, small and out of the way. */
function Languages() {
  const { lang, setLang } = useLang();
  return <p className="auth-langs"><select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value)}>{Object.entries(LANGUAGES).map(([k, l]) => <option key={k} value={k} lang={k}>{l.name}</option>)}</select></p>;
}

export function LeadForm({ path }) {
  const [state, submit] = useSubmit((form) => call(path, form));
  if (state.done) return <p className="ok" role="status">Thank you. We will be in touch shortly.</p>;
  return (
    <form className="form" onSubmit={submit}>
      <Input label="Your name" name="name" required autoComplete="name" />
      <Input label="Phone" name="phone" type="tel" autoComplete="tel" />
      <Input label="Email" name="email" type="email" autoComplete="email" />
      <Input label="Business (optional)" name="company" autoComplete="organization" />
      <label>How can we help?<textarea autoComplete="off" name="message" rows="4" /></label>
      <input className="hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      {state.error && <p className="err" role="alert">{state.error}</p>}
      <button className="btn big" disabled={state.busy}>{state.busy ? 'Sending…' : 'Send'}</button>
    </form>
  );
}

export function PublicForm() {
  const { key } = useParams();
  const [name, setName] = useState('');
  const [missing, setMissing] = useState(false);
  useEffect(() => { call(`public/lead/${key}`).then((d) => setName(d.name)).catch(() => setMissing(true)); }, [key]);
  if (missing) return <main className="auth"><div className="panel"><h1>This form is not available</h1></div></main>;
  return <main className="auth"><div className="panel"><h1>{name || 'Enquiry'}</h1><p>Send us your enquiry.</p><LeadForm path={`public/lead/${key}`} /></div></main>;
}

export function Auth({ mode }) {
  const [params] = useSearchParams();
  const [needCode, setNeedCode] = useState(false);
  const [show, setShow] = useState(false);
  const { lang } = useLang();
  const visitor = useVisitor();
  const [country, setCountry] = useState('');
  const here = country || visitor.country;
  const place = regionOf({ region: { country: here } });
  const [state, submit] = useSubmit(async ({ confirm, ...form }) => {
    if (mode !== 'login' && confirm !== form.password) throw new Error('The two passwords do not match. Type the same password in both boxes.');
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // The device's time zone is right for owners at home; if they pick another country, its own zone is used.
    const out = await call(`auth/${mode}`, { ...form, acceptTerms: form.acceptTerms === 'on', ...(mode === 'signup' && here === visitor.country && { timezone: zone }) });
    if (out?.needCode) { setNeedCode(true); return; }
    window.location.assign('/app');
  });
  const signup = mode !== 'login';
  const title = { login: 'Welcome back', signup: 'Start your free trial', setup: 'Set up your platform' }[mode];
  return (
    <main className="auth">
      <div className="panel">
        <Logo />
        <h1>{title}</h1>
        <form className="form" onSubmit={submit}>
          {mode === 'setup' && <Input label="Setup token" name="setupToken" type="password" required />}
          {signup && <Input label={mode === 'setup' ? 'Your company name' : 'Business name'} name="company" required autoComplete="organization" />}
          {mode === 'signup' && <label>Industry<select name="industry" defaultValue={INDUSTRIES[params.get('industry')] ? params.get('industry') : 'general'}>{INDUSTRY_LIST.map((p) => <option key={p.slug} value={p.slug}>{__t(tradeName(p, place))}</option>)}</select></label>}
          {mode === 'signup' && <label>Country<select name="country" value={here} onChange={(e) => setCountry(e.target.value)}>{countryList(lang).map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select><small>{`Amounts will be in ${place.currency}, with ${place.tax} and local dates.`}</small></label>}
          {signup && <Input label="Your name" name="name" required autoComplete="name" />}
          {mode === 'signup' && <Input label="Phone (optional)" name="phone" type="tel" autoComplete="tel" placeholder={`+${place.dial}`} />}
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
        <Languages />
      </div>
    </main>
  );
}

export function Forgot() {
  const [sent, setSent] = useState(null);
  const [state, submit] = useSubmit(async (form) => setSent(await call('auth/forgot', form)));
  return (
    <main className="auth"><div className="panel">
      <Logo />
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

export function Reset() {
  const [params] = useSearchParams();
  const [state, submit] = useSubmit((form) => call('auth/reset', { token: params.get('token'), password: form.password }));
  return (
    <main className="auth"><div className="panel">
      <Logo />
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

export function Verify() {
  const [params] = useSearchParams();
  const [state, setState] = useState({ busy: true });
  useEffect(() => {
    call('auth/verify', { token: params.get('token') }).then(() => setState({ done: true })).catch((e) => setState({ error: e.message }));
  }, [params]);
  return (
    <main className="auth"><div className="panel">
      <Logo />
      <h1>Confirm your email</h1>
      {state.busy && <p>Checking your link…</p>}
      {state.done && <p className="ok" role="status">Thank you, your email is confirmed. <Link to="/app">Open KnightArc</Link></p>}
      {state.error && <p className="err" role="alert">{state.error}</p>}
    </div></main>
  );
}

export function Share() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [round, setRound] = useState(0);
  const { lang } = useLang();
  useEffect(() => { call(`public/share/${token}`).then(setData).catch((e) => setError(e.message)); }, [token, round]);
  const [state, submit] = useSubmit(async (form) => { await call(`public/share/${token}/accept`, form); setRound((r) => r + 1); });
  if (error) return <main className="auth"><div className="panel"><h1>{error}</h1></div></main>;
  if (!data) return <p className="loading">Loading…</p>;
  const { doc, client, seller, type } = data;
  const place = regionOf({ region: data.region });
  const rs = (v) => formatMoney(v, place);
  const when = (v) => new Date(`${v}T00:00:00`).toLocaleDateString(`${lang}-${place.country}`, { day: 'numeric', month: 'long', year: 'numeric' });
  const heading = type === 'quotations' ? 'Quotation' : doc.docType === 'proforma' ? 'Proforma invoice' : doc.docType === 'tax-invoice' ? 'Tax invoice' : 'Invoice';
  return (
    <main className="paper-bg">
      <article className="paper">
        <header>
          <div>{seller.logo && <img src={seller.logo} alt="" className="paper-logo" />}<h2>{seller.legalName || seller.name}</h2><p>{[seller.address, seller.phone, seller.email, seller.gstin && `${place.taxId} ${seller.gstin}`].filter(Boolean).join(', ')}</p></div>
          <div className="right"><h1 style={{ color: seller.color }}>{__t(heading)}</h1><p>{doc.number}{doc.date && <><br />{when(doc.date)}</>}{doc.dueDate && <><br />Due {when(doc.dueDate)}</>}{doc.validUntil && <><br />Valid until {when(doc.validUntil)}</>}</p></div>
        </header>
        {client && <p>For <b>{client.name}</b>{client.company ? `, ${client.company}` : ''}{client.address ? `, ${client.address}` : ''}{client.gstin ? `, ${place.taxId} ${client.gstin}` : ''}</p>}
        {doc.title && <h3>{doc.title}</h3>}
        <table>
          <thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
          <tbody>{doc.items.map((i, n) => <tr key={n}><td>{i.desc}</td><td>{i.qty}</td><td>{rs(i.price)}</td><td>{rs(i.qty * i.price)}</td></tr>)}</tbody>
        </table>
        <dl>
          {[['Subtotal', doc.totals.subtotal], [doc.totals.discountPct ? `Discount (${doc.totals.discountPct}%)` : 'Discount', -doc.totals.discount], ...(place.india ? [['CGST', doc.totals.cgst], ['SGST', doc.totals.sgst], ['IGST', doc.totals.igst]] : [[`${place.tax}${doc.gstRate ? ` ${doc.gstRate}%` : ''}`, doc.totals.gst]]), ['Round off', doc.totals.roundOff]].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{sentence(k)}</dt><dd>{rs(v)}</dd></div>)}
          <div className="grand"><dt>Total</dt><dd>{rs(doc.totals.total)}</dd></div>
        </dl>
        {(seller.upiId || seller.bankDetails) && <p>Pay to: {[seller.upiId, seller.bankDetails].filter(Boolean).join(', ')}</p>}
        {doc.status !== 'paid' && doc.status !== 'cancelled' && type === 'invoices' && <PayQr upiId={seller.upiId} payLink={seller.payLink} name={seller.legalName || seller.name} amount={doc.totals.total} note={doc.number} />}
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


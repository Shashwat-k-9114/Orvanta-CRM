// Dashboard, team, settings, plan & billing, and our own platform console.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ROLES, MANAGERS } from '../../shared/schema.js';
import { INDUSTRIES } from '../../shared/industries.js';
import { quotePrice, money, FEATURE_LABELS } from '../../shared/pricing.js';
import { gstState, GST_STATES } from '../../shared/taxids.js';
import { api, useAdmin, useLoad, cash, day, label, download, RESOURCES, showDate, showTime, region } from './lib';
import { __t, lower, sentence, useLang, LANGUAGES } from '../i18n/index.js';
import { COUNTRIES, countryList, regionOf } from '../../shared/region.js';
import qrcode from 'qrcode-generator';
import { State, Badge, Sheet, ContactActions, TaxIdInput } from './ui';
import PayQr from '../PayQr';

const Panel = ({ title, items, empty, children }) => (
  <section className="card">
    <h2>{title} <span className="count">{items.length}</span></h2>
    <ul className="mini">{items.length ? items.map(children) : <li className="muted">{empty}</li>}</ul>
  </section>
);

function Bars({ rows }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.booked, r.collected]));
  const month = (m) => showDate(`${m}-01`, { month: 'short' });
  return (
    <section className="card">
      <h2>Last six months</h2>
      <div className="legend"><span className="k booked">Booked</span><span className="k collected">Collected</span></div>
      <div className="bars">
        {rows.map((r) => (
          <div key={r.month} className="bar-col" title={`${month(r.month)}: booked ${cash(r.booked)}, collected ${cash(r.collected)}`}>
            <div className="bar-pair">
              <i className="booked" style={{ height: `${(r.booked / max) * 100}%` }} />
              <i className="collected" style={{ height: `${(Math.max(0, r.collected) / max) * 100}%` }} />
            </div>
            <small>{month(r.month)}</small>
          </div>
        ))}
      </div>
      <table className="sr-only"><tbody>{rows.map((r) => <tr key={r.month}><th>{r.month}</th><td>{r.booked}</td><td>{r.collected}</td></tr>)}</tbody></table>
    </section>
  );
}

export function Dashboard() {
  const { user, org, entitlement } = useAdmin();
  const { data: d, loading, error, reload } = useLoad('dashboard');
  const [copied, setCopied] = useState(false);
  const form = `${window.location.origin}/f/${org.publicKey}`;
  return (
    <>
      <div className="page-head"><h1>Numbers</h1><button className="b ghost" onClick={reload}>Refresh</button></div>
      <State loading={loading && !d} error={error} onRetry={reload}>
        {d && (
          <>
            <div className="stats">
              <Link to="/app/r/leads"><small>New {lower(RESOURCES.leads.label)}</small><b>{d.counts.newLeads}</b></Link>
              <Link to="/app/r/leads?view=list"><small>Open {lower(RESOURCES.leads.label)}</small><b>{d.counts.openLeads}</b></Link>
              <Link to="/app/r/orders"><small>Open {lower(RESOURCES.orders.label)}</small><b>{d.counts.openOrders}</b></Link>
              <Link to="/app/r/tickets"><small>Open {lower(RESOURCES.tickets.label)}</small><b>{d.counts.openTickets}</b></Link>
              {d.money && <>
                <div><small>Collected this month</small><b>{cash(d.money.collectedThisMonth)}</b></div>
                <div><small>Owed to you</small><b>{cash(d.money.receivable)}</b></div>
                <div><small>You owe</small><b>{cash(d.money.payable)}</b></div>
                <div><small>Pipeline value</small><b>{cash(d.money.pipeline)}</b></div>
              </>}
            </div>
            <div className="cols">
              <div>
                {d.today.length > 0 && <Panel title="Today" items={d.today} empty="">
                  {(x) => <li key={x.id}><Link to={`/app/r/${x.type}/${x.id}`}>{x.time} {x.name}</Link><span>{x.who}</span></li>}
                </Panel>}
                <Panel title="Follow up" items={d.followUps} empty="You are all caught up.">
                  {(l) => <li key={l.id}><Link to={`/app/r/leads/${l.id}`}>{l.name}</Link><span><Badge v={l.priority} /> {day(l.nextFollowUp)}</span><ContactActions compact contact={l} links={{ leadId: l.id }} /></li>}
                </Panel>
                <Panel title="Tasks due" items={d.tasks} empty="No tasks due.">
                  {(t) => <li key={t.id}><Link to={`/app/r/tasks/${t.id}`}>{t.title}</Link><span>{day(t.due)}</span></li>}
                </Panel>
                {d.money && <Panel title="Payments to collect" items={d.dues} empty="Nothing outstanding.">
                  {(o) => <li key={o.id}><Link to={`/app/r/orders/${o.id}`}>{o.number} · {o.title}</Link><span><b>{cash(o.balance)}</b></span></li>}
                </Panel>}
              </div>
              <div>
                {d.money && <Bars rows={d.money.byMonth} />}
                <Panel title="Coming up" items={d.upcoming} empty="Nothing due in the next 30 days.">
                  {(x) => <li key={`${x.type}-${x.id}`}><Link to={`/app/r/${x.type}/${x.id}`}>{x.name} · {x.what}</Link><span>{day(x.date)}</span></li>}
                </Panel>
                {RESOURCES.products && <Panel title="Low stock" items={d.lowStock} empty="Nothing is running low.">
                  {(p) => <li key={p.id}><Link to={`/app/r/products/${p.id}`}>{p.name}</Link><span>{p.stock || 0} left</span></li>}
                </Panel>}
                <section className="card">
                  <h2>Your enquiry form</h2>
                  <p className="muted">Share this link or put it on your website. Submissions arrive as {lower(RESOURCES.leads.label)}.</p>
                  <div className="share"><input autoComplete="off" readOnly aria-label="Enquiry form link" value={form} onFocus={(e) => e.target.select()} />
                    <button className="b" onClick={() => navigator.clipboard.writeText(form).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy'}</button></div>
                </section>
              </div>
            </div>
          </>
        )}
      </State>
    </>
  );
}

export function Team() {
  const { user, toast, entitlement } = useAdmin();
  const { data, loading, error, reload } = useLoad('users');
  const [edit, setEdit] = useState(null);
  const isOwner = user.role === 'owner';
  async function save(e) {
    e.preventDefault();
    try {
      const { id, ...body } = edit;
      if (!body.password) delete body.password;
      await api(id ? `users/${id}` : 'users', { method: id ? 'PUT' : 'POST', body });
      toast('Saved');
      setEdit(null);
      reload();
    } catch (err) { toast(err.message, true); }
  }
  const set = (k) => (e) => setEdit((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  return (
    <>
      <div className="page-head"><h1>Team</h1>{isOwner && <button className="b primary" onClick={() => setEdit({ name: '', email: '', role: 'sales', password: '' })}>Add person</button>}</div>
      <p className="muted">{data?.items.filter((u) => u.active).length ?? 0} of {entitlement.seats} seats used.</p>
      <State loading={loading} error={error} onRetry={reload}>
        <ul className="mini card">
          {data?.items.map((u) => (
            <li key={u.id}>
              <span>{u.name} {u.email && <small>· {u.email}</small>}</span>
              <span>{label(u.role)} {!u.active && '(disabled)'} {isOwner && <button className="b ghost" onClick={() => setEdit({ ...u, password: '' })}>Edit</button>}</span>
            </li>
          ))}
        </ul>
      </State>
      <p className="muted">Owner: everything. Manager: everything except staff accounts. Sales, operations and accounts each change their own area.</p>
      {edit && (
        <Sheet title={edit.id ? `Edit ${edit.name}` : 'Add person'} onClose={() => setEdit(null)}>
          <form onSubmit={save}>
            <label>Name<input autoComplete="off" required value={edit.name} onChange={set('name')} /></label>
            {!edit.id && <label>Email<input autoComplete="off" type="email" required value={edit.email} onChange={set('email')} /></label>}
            <label>Role<select value={edit.role} onChange={set('role')}>{ROLES.map((r) => <option key={r} value={r}>{label(r)}</option>)}</select></label>
            <label>{edit.id ? 'New password (leave blank to keep)' : 'Temporary password (10+ characters)'}<input type="password" autoComplete="new-password" minLength={10} required={!edit.id} value={edit.password} onChange={set('password')} /></label>
            {edit.id && <label className="inline"><input type="checkbox" checked={!!edit.active} onChange={set('active')} /> Account active</label>}
            <button className="b primary block">Save</button>
          </form>
        </Sheet>
      )}
    </>
  );
}

/** Country, time zone and tax details. What is asked for follows the country. */
function BusinessDetails({ send }) {
  const { org } = useAdmin();
  const { lang } = useLang();
  const [place, setPlace] = useState(org.region);
  const [company, setCompany] = useState(org.company);
  const here = regionOf({ region: { country: place.country }, company });
  const set = (k) => (e) => setCompany({ ...company, [k]: e?.target ? e.target.value : e });
  const zones = useMemo(() => { try { return Intl.supportedValuesOf('timeZone'); } catch { return [place.timezone]; } }, [place.timezone]);
  const input = (k, text, props = {}) => <label>{__t(text)}<input value={company[k] ?? ''} autoComplete="off" onChange={set(k)} {...props} /></label>;
  const save = (e) => { e.preventDefault(); send('org', { region: place, company }, 'Saved'); };
  const changed = place.country !== org.region.country;
  return (
    <form className="card" onSubmit={save}>
      <h2>Business details</h2>
      <p className="muted">Printed on quotations, invoices and bills.</p>
      <label>Country<select value={place.country} disabled={org.regionLocked} onChange={(e) => setPlace({ country: e.target.value, timezone: COUNTRIES[e.target.value].timezone })}>{countryList(lang).map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
        <small className="muted">{org.regionLocked ? 'Fixed, because bills or payments already exist in this currency.' : `Amounts are in ${here.currency}. This is fixed once you record your first bill or payment.`}</small></label>
      <label>Time zone<select value={place.timezone} onChange={(e) => setPlace({ ...place, timezone: e.target.value })}>{(zones.includes(place.timezone) ? zones : [place.timezone, ...zones]).map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</select></label>
      {input('legalName', 'Legal name')}
      {here.india ? (
        <>
          <label>GSTIN<TaxIdInput kind="gstin" value={company.gstin || ''} onChange={set('gstin')} /></label>
          <p className="muted">GST is charged on quotations, invoices and bills only once your GSTIN is saved here.</p>
          <label>PAN<TaxIdInput kind="pan" value={company.pan || ''} onChange={set('pan')} /></label>
          <label>State (for GST)<select value={gstState(company.gstin) || company.state || ''} disabled={!!gstState(company.gstin)} onChange={set('state')}><option value="">Choose state</option>{Object.entries(GST_STATES).sort((x, y) => x[1].localeCompare(y[1])).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
        </>
      ) : (
        <>
          <label>{here.taxId}<input value={changed ? '' : company.gstin || ''} autoComplete="off" maxLength="40" onChange={set('gstin')} /></label>
          <label>Your usual {here.tax} rate (%)<input autoComplete="off" type="number" min="0" max="60" step="any" value={company.taxRate ?? ''} placeholder={here.rate === null ? '' : String(here.rate)} onChange={set('taxRate')} />
            <small className="muted">{here.rate === null ? 'This varies by place. Enter the rate you must charge, or leave it blank to charge none.' : `The usual rate is ${here.rate}%. Please confirm yours with an accountant. Tax is added once either box is filled.`}</small></label>
        </>
      )}
      {input('address', 'Address')}
      {input('phone', 'Phone', { type: 'tel' })}
      {input('email', 'Email', { type: 'email' })}
      {here.india ? input('upiId', 'UPI ID') : <label>Payment page link<input autoComplete="off" type="url" value={company.payLink ?? ''} placeholder="https://" onChange={set('payLink')} /><small className="muted">Your Stripe, PayPal or other payment link. It becomes a scan-to-pay code on bills and invoices.</small></label>}
      {input('bankDetails', 'Bank details')}
      <button className="b primary">Save</button>
    </form>
  );
}

/** The owner can close the business's account; it is erased after 30 days unless they change their mind. */
function CloseAccount() {
  const { org, toast, refresh } = useAdmin();
  const [password, setPassword] = useState('');
  const act = async (body, done) => { try { await api('org/delete', { method: 'POST', body }); toast(done); setPassword(''); refresh(); } catch (e) { toast(e.message, true); } };
  return (
    <section className="card">
      <h2>Close this account</h2>
      {org.deleteOn ? (
        <><p>Everything in this workspace will be erased on <b>{day(org.deleteOn)}</b>.</p><button className="b primary" onClick={() => act({ cancel: true }, 'Your account stays open')}>Keep my account</button></>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (window.confirm('Erase this workspace in 30 days? Download a backup first. You can change your mind until then.')) act({ password }, 'Your account will close in 30 days'); }}>
          <p className="muted">All records, files and staff accounts are erased 30 days after you ask. Download a <Link to="/app/x/import">backup</Link> first.</p>
          <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <button className="b ghost danger">Close account</button>
        </form>
      )}
    </section>
  );
}

/** WhatsApp Business and IndiaMART, each switched on with the business's own keys. */
function Connections() {
  const { user, toast, refresh } = useAdmin();
  const { data, reload } = useLoad('connectors');
  const [wa, setWa] = useState(null);
  const [im, setIm] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setWa(data.whatsapp); }, [data]);
  if (!data || !wa) return null;
  const owner = user.role === 'owner';
  const save = async (body, done) => {
    setBusy(true);
    try { await api('connectors', { method: 'PUT', body }); toast(done); reload(); refresh(); setIm(''); } catch (e) { toast(e.message, true); }
    setBusy(false);
  };
  const pull = async () => {
    setBusy(true);
    try { const r = await api('connectors/indiamart/pull', { method: 'POST' }); toast(r.added ? `${r.added} new IndiaMART leads added` : 'No new IndiaMART leads in the last 7 days'); reload(); } catch (e) { toast(e.message, true); }
    setBusy(false);
  };
  return (
    <section className="card">
      <h2>Connections</h2>
      <form onSubmit={(e) => { e.preventDefault(); save({ whatsapp: wa }, 'WhatsApp settings saved'); }}>
        <h3>WhatsApp Business {data.whatsapp.connected ? <Badge v="connected" /> : null}</h3>
        <p className="muted">Send messages from your own WhatsApp Business number instead of opening WhatsApp each time, and send appointment reminders automatically the day before. You need a Meta WhatsApp Business account and an approved message template with one variable, {'{{1}}'}, for the whole message.</p>
        <label>Phone number ID<input autoComplete="off" inputMode="numeric" disabled={!owner} value={wa.phoneNumberId} onChange={(e) => setWa({ ...wa, phoneNumberId: e.target.value })} /></label>
        <label>Permanent access token<input type="password" autoComplete="off" disabled={!owner} placeholder={data.whatsapp.token || ''} value={wa.token?.startsWith('••') ? '' : wa.token || ''} onChange={(e) => setWa({ ...wa, token: e.target.value })} /></label>
        <label>Template name<input autoComplete="off" disabled={!owner} placeholder="e.g. knightarc_message" value={wa.template} onChange={(e) => setWa({ ...wa, template: e.target.value })} /></label>
        <label>Template language<select disabled={!owner} value={wa.language} onChange={(e) => setWa({ ...wa, language: e.target.value })}>{[['en', 'English'], ['en_US', 'English (US)'], ['en_GB', 'English (UK)'], ['hi', 'हिन्दी'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['pt_BR', 'Português (Brasil)'], ['pt_PT', 'Português (Portugal)'], ['ar', 'العربية']].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="check"><input type="checkbox" disabled={!owner} checked={wa.autoRemind} onChange={(e) => setWa({ ...wa, autoRemind: e.target.checked })} /> Send reminders for tomorrow's appointments and bookings every morning</label>
        {owner && <div className="row-actions"><button className="b primary" disabled={busy}>Save</button>{data.whatsapp.connected && <button type="button" className="b ghost danger" disabled={busy} onClick={() => save({ whatsapp: { disconnect: true } }, 'WhatsApp disconnected')}>Disconnect</button>}</div>}
      </form>
      {region().india && <form onSubmit={(e) => { e.preventDefault(); save({ indiamart: { key: im } }, 'IndiaMART connected'); }}>
        <h3>IndiaMART leads {data.indiamart.connected ? <Badge v="connected" /> : null}</h3>
        <p className="muted">Every IndiaMART enquiry arrives as a hot lead, checked each morning. Generate a Pull API key in IndiaMART Lead Manager → Import/Export Leads → Pull API (paid IndiaMART plans). The key expires if unused for 7 days.</p>
        {owner && <label>Pull API key<input type="password" autoComplete="off" placeholder={data.indiamart.key || ''} value={im} onChange={(e) => setIm(e.target.value)} /></label>}
        <div className="row-actions">
          {owner && <button className="b primary" disabled={busy || !im}>Save key</button>}
          {data.indiamart.connected && <button type="button" className="b" disabled={busy} onClick={pull}>Fetch last 7 days now</button>}
          {owner && data.indiamart.connected && <button type="button" className="b ghost danger" disabled={busy} onClick={() => save({ indiamart: { disconnect: true } }, 'IndiaMART disconnected')}>Disconnect</button>}
        </div>
      </form>}
    </section>
  );
}

/** Authenticator-app codes on sign-in, with recovery codes shown once. */
function TwoFactor() {
  const { user, toast, refresh } = useAdmin();
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState(null);
  const [off, setOff] = useState({ password: '', code: '' });
  const step = async (body) => api('auth/2fa', { method: 'POST', body });
  const start = async () => { try { setSetup(await step({ step: 'start' })); } catch (e) { toast(e.message, true); } };
  const confirm = async (e) => {
    e.preventDefault();
    try { const r = await step({ step: 'confirm', code }); setRecovery(r.recovery); setSetup(null); setCode(''); refresh(); } catch (err) { toast(err.message, true); }
  };
  const turnOff = async (e) => {
    e.preventDefault();
    try { await step({ step: 'off', ...off }); setOff({ password: '', code: '' }); toast('Two-step sign-in is off'); refresh(); } catch (err) { toast(err.message, true); }
  };
  const qr = setup && (() => { const q = qrcode(0, 'M'); q.addData(setup.url); q.make(); return q.createDataURL(4, 8); })();
  return (
    <section className="card">
      <h2>Two-step sign-in</h2>
      {recovery ? (
        <>
          <p><b>It is on.</b> Save these recovery codes somewhere safe. Each works once if you lose your phone. They will not be shown again.</p>
          <pre className="codes">{recovery.join('\n')}</pre>
          <button className="b" onClick={() => download('knightarc-recovery-codes.txt', recovery.join('\n'), 'text/plain')}>Download codes</button>
        </>
      ) : user.twoFactor ? (
        <form onSubmit={turnOff}>
          <p className="muted">On. You enter a code from your authenticator app each time you sign in.</p>
          <label>Password<input type="password" autoComplete="current-password" required value={off.password} onChange={(e) => setOff({ ...off, password: e.target.value })} /></label>
          <label>Current code<input inputMode="numeric" autoComplete="one-time-code" required value={off.code} onChange={(e) => setOff({ ...off, code: e.target.value })} /></label>
          <button className="b ghost danger">Turn off</button>
        </form>
      ) : setup ? (
        <form onSubmit={confirm}>
          <p>Scan this with Google Authenticator, Microsoft Authenticator or any authenticator app, then enter the 6-digit code it shows.</p>
          <img src={qr} alt="QR code to add KnightArc to your authenticator app" width="180" height="180" style={{ imageRendering: 'pixelated' }} />
          <p><a className="b" href={setup.url}>Open in authenticator app</a> <span className="muted">on this phone</span></p>
          <p className="muted">Can’t scan or open it? Enter this key in the app: <code>{setup.secret.match(/.{1,4}/g).join(' ')}</code> <button type="button" className="b ghost" onClick={() => navigator.clipboard.writeText(setup.secret).then(() => toast('Key copied'))}>Copy key</button></p>
          <label>6-digit code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required value={code} onChange={(e) => setCode(e.target.value)} /></label>
          <button className="b primary">Turn on</button>
        </form>
      ) : (
        <>
          <p className="muted">Off. Add a code from your phone to every sign-in, so a stolen password is not enough. Recommended for owners and managers.</p>
          <button className="b primary" onClick={start}>Set up two-step sign-in</button>
        </>
      )}
    </section>
  );
}

export function Settings({ onSignOut }) {
  const { user, org, entitlement, toast, refresh } = useAdmin();
  const { lang, setLang } = useLang();
  const [brand, setBrand] = useState(org.brand);
  const [pass, setPass] = useState({ current: '', next: '' });
  const send = async (path, body, done) => {
    try { await api(path, { method: path === 'org' ? 'PUT' : 'POST', body }); toast(done); refresh(); } catch (e) { toast(e.message, true); }
  };
  const submit = (fn) => (e) => { e.preventDefault(); fn(); };
  return (
    <>
      <div className="page-head"><h1>Settings</h1></div>
      <div className="cols">
        {user.role === 'owner' && <BusinessDetails key={org.region.country} send={send} />}
        <div>
          <section className="card">
            <h2>Language</h2>
            <p className="muted">For you on this device. Each person can choose their own.</p>
            <div className="langs">{Object.entries(LANGUAGES).map(([k, l]) => <button key={k} type="button" lang={k} aria-pressed={lang === k} onClick={() => setLang(k)}>{l.name}</button>)}</div>
          </section>
          {user.role === 'owner' && (
            <section className="card">
              <h2>Sections</h2>
              <label className="check">
                <input type="checkbox" checked={!!org.modules?.stock} onChange={(e) => send('org', { modules: { stock: e.target.checked } }, e.target.checked ? 'Stock & purchasing switched on' : 'Stock & purchasing switched off')} />
                <span><b>Stock & purchasing</b><br /><small className="muted">Inventory, purchase orders, goods received and stock counts. Switching it off only hides these sections; nothing is deleted.</small></span>
              </label>
            </section>
          )}
          {user.role === 'owner' && (
            <form className="card" onSubmit={submit(() => send('org', { brand }, 'Branding saved'))}>
              <h2>White label</h2>
              {entitlement.features.includes('branding') ? (
                <>
                  <label>Logo link (https)<input autoComplete="off" value={brand.logo || ''} onChange={(e) => setBrand({ ...brand, logo: e.target.value })} /></label>
                  <label>Accent colour<input autoComplete="off" type="color" value={brand.color || '#5b4bdb'} onChange={(e) => setBrand({ ...brand, color: e.target.value })} /></label>
                  <button className="b primary">Save</button>
                </>
              ) : <p className="muted">Your own logo and colour are part of the Business plan. <Link to="/app/billing">See plans</Link></p>}
            </form>
          )}
          {MANAGERS.includes(user.role) && <Connections />}
          {MANAGERS.includes(user.role) && (
            <section className="card">
              <h2>Sample records</h2>
              <p className="muted">Sample customers, enquiries, items, a quotation and a task help you see how things fit together. Add them from any empty list, and remove them here when you are ready to start.</p>
              <button className="b ghost danger" onClick={() => window.confirm('Remove all sample records? Records you added yourself are not touched.') && api('x/sample-data', { method: 'POST', body: { remove: true } }).then((r) => toast(r.removed ? `${r.removed} sample records removed` : 'There are no sample records')).catch((e) => toast(e.message, true))}>Remove sample records</button>
            </section>
          )}
          <TwoFactor />
          <form className="card" onSubmit={submit(() => { send('auth/password', pass, 'Password changed'); setPass({ current: '', next: '' }); })}>
            <h2>My password</h2>
            <p className="muted">{user.name} · {user.email}</p>
            <label>Current password<input type="password" autoComplete="current-password" required value={pass.current} onChange={(e) => setPass({ ...pass, current: e.target.value })} /></label>
            <label>New password (10+ characters)<input type="password" autoComplete="new-password" minLength={10} required value={pass.next} onChange={(e) => setPass({ ...pass, next: e.target.value })} /></label>
            <button className="b primary">Change password</button>
          </form>
          <button className="b" onClick={onSignOut}>Sign out</button>
          {user.role === 'owner' && !org.isPlatform && <CloseAccount />}
        </div>
      </div>
    </>
  );
}

export function Billing() {
  const { user, org, pricing, payTo, entitlement, storageUsedMb, toast, refresh } = useAdmin();
  const [utr, setUtr] = useState('');
  const [choice, setChoice] = useState({ plan: org.planRequest?.plan || (pricing.plans[entitlement.plan] ? entitlement.plan : 'growth'), seats: org.planRequest?.seats || Math.max(1, entitlement.seats || 1), extraStorageGb: org.planRequest?.extraStorageGb || 0, cycle: 'annual', coupon: '' });
  const currency = region().india ? 'inr' : 'usd';
  const price = (v) => money(v, currency);
  const gst = { registered: !!payTo.gstin, sellerState: payTo.state, buyerState: gstState(org.company.gstin) || org.company.state || '' };
  const q = quotePrice(pricing, { ...choice, currency, gst });
  const plan = pricing.plans[choice.plan];
  const set = (k) => (e) => setChoice({ ...choice, [k]: e.target.value });
  const per = choice.cycle === 'annual' ? 'year' : 'month';
  const gb = (mb) => (mb >= 1024 ? `${Math.round((mb / 1024) * 10) / 10} GB` : `${mb} MB`);
  async function request(e) {
    e.preventDefault();
    try { await api('org/plan', { method: 'POST', body: { ...choice, utr } }); toast(payTo.razorpay && region().india ? 'Your payment link is ready above.' : 'Request sent. We will be in touch to activate it.'); refresh(); } catch (err) { toast(err.message, true); }
  }
  return (
    <>
      <div className="page-head"><h1>Plan & billing</h1></div>
      <div className="stats">
        <div><small>Current plan</small><b>{sentence(entitlement.planName)}</b></div>
        <div><small>Status</small><b>{__t(label(entitlement.state))}</b></div>
        <div><small>Users</small><b>{entitlement.seats}</b></div>
        <div><small>Storage used</small><b>{storageUsedMb ?? 0} MB of {gb(entitlement.storageMb)}</b></div>
        {org.paidUntil && <div><small>Paid until</small><b>{day(org.paidUntil)}</b></div>}
        {entitlement.state === 'trial' && <div><small>Trial ends</small><b>{day(org.trialEnds)}</b></div>}
      </div>
      {org.planRequest?.pay?.url && <p className="card notice"><a className="b primary" href={org.planRequest.pay.url} target="_blank" rel="noopener noreferrer">Pay {money(org.planRequest.amount, org.planRequest.currency)} securely by UPI, card or netbanking</a> Your plan starts as soon as the payment goes through.</p>}
      {org.planRequest && <p className="card notice">Requested: {label(org.planRequest.plan)} for {org.planRequest.seats} users{org.planRequest.extraStorageGb ? ` + ${org.planRequest.extraStorageGb} GB` : ''}, billed {org.planRequest.cycle}. {org.planRequest.utr ? ' We are checking your payment.' : ' Pay below or wait for us to contact you.'}</p>}
      {user.role === 'owner' && !org.isPlatform && (
        <form className="card narrow" onSubmit={request}>
          <h2>{entitlement.state === 'active' ? 'Change plan' : 'Choose a plan'}</h2>
          <label>Plan<select value={choice.plan} onChange={set('plan')}>{Object.entries(pricing.plans).map(([k, p]) => <option key={k} value={k}>{p.name}: {price(p[currency])} per user per month, {p.storageGbPerUser} GB per user</option>)}</select></label>
          <label>Users<input autoComplete="off" type="number" min="1" max={plan.maxUsers} value={choice.seats} onChange={set('seats')} /></label>
          <label>Extra storage (GB){' '}<small className="muted">{q.includedGb} GB included; {price(q.storageRate)} per extra GB per month</small><input autoComplete="off" type="number" min="0" value={choice.extraStorageGb} onChange={set('extraStorageGb')} /></label>
          <label>Billing<select value={choice.cycle} onChange={set('cycle')}><option value="annual">Annual (best price)</option><option value="monthly">Monthly ({Math.round((pricing.monthlyUplift - 1) * 100)}% more)</option></select></label>
          <label>Coupon code<input autoComplete="off" value={choice.coupon} onChange={set('coupon')} /></label>
          <dl className="quote">
            <div><dt>{q.users} user{q.users > 1 ? 's' : ''} × {price(q.perUserMonth)} × {q.months} month{q.months > 1 ? 's' : ''}{q.volumePct ? ` (${q.volumePct}% volume discount)` : ''}{q.couponPct ? ` (${q.couponPct}% coupon)` : ''}</dt><dd>{price(q.seatsAmount)}</dd></div>
            {q.extraGb > 0 && <div><dt>Extra storage, {q.extraGb} GB</dt><dd>{price(q.storage)}</dd></div>}
            <div><dt>Subtotal</dt><dd>{price(q.subtotal)}</dd></div>
            {q.tax > 0 && (q.igst ? <div><dt>IGST {q.rate}%</dt><dd>{price(q.igst)}</dd></div> : <><div><dt>CGST {q.rate / 2}%</dt><dd>{price(q.cgst)}</dd></div><div><dt>SGST {q.rate / 2}%</dt><dd>{price(q.sgst)}</dd></div></>)}
            <div className="grand"><dt>Total per {per}</dt><dd>{price(q.total)}</dd></div>
          </dl>
          {region().india && !payTo.gstin && <p className="muted">No GST is charged while {payTo.name} is not GST registered.</p>}
          {region().india && payTo.gstin && !org.company.gstin && <p className="muted">Add your GSTIN in Settings to claim input tax credit on this invoice.</p>}
          <p className="muted">{plan.features.filter((f) => region().india || f !== 'tally').map((f) => __t(!region().india && f === 'gst' ? 'Tax report for your accountant' : FEATURE_LABELS[f])).join(' · ')}</p>
          {!region().india ? <p className="muted">Prices are in US dollars. Send the request and we will email you a secure card payment link. Your plan starts when it is paid.</p> : payTo.razorpay ? <p className="muted">Pay by UPI, card or netbanking through Razorpay. Your plan switches on automatically.</p> : payTo.upiId ? (
            <>
              <PayQr upiId={payTo.upiId} name={payTo.name} amount={Math.round(q.total)} note={`${org.name} ${choice.plan}`} />
              <label>UPI reference number (UTR), after paying<input autoComplete="off" value={utr} onChange={(e) => setUtr(e.target.value)} inputMode="numeric" /></label>
            </>
          ) : payTo.bankDetails ? <p>Pay by bank transfer: {payTo.bankDetails}</p> : null}
          <button className="b primary">{payTo.razorpay && region().india ? `Continue to pay ${price(q.total)}` : utr ? 'I have paid' : 'Request this plan'}</button>
        </form>
      )}
    </>
  );
}

export function AuditLog() {
  const { data, loading, error, reload } = useLoad('audit');
  return (
    <>
      <div className="page-head"><h1>Activity log</h1></div>
      <State loading={loading} error={error} onRetry={reload}>
        <ul className="mini card">
          {data?.items.map((a) => <li key={a.id}><span><b>{a.user_name}</b> {a.action} {a.type} {a.summary && `· ${a.summary}`}</span><span>{showTime(a.at)}</span></li>)}
        </ul>
      </State>
    </>
  );
}

/* ---------------- platform console (our company only) ---------------- */

function TenantSheet({ t, pricing, onClose, onSaved }) {
  const { toast } = useAdmin();
  const [temp, setTemp] = useState(null);
  const reset = async () => {
    if (!window.confirm('Reset the owner password? Confirm you are really speaking to them.')) return;
    try { setTemp(await api(`platform/tenants/${t.id}`, { method: 'PUT', body: { resetOwner: true } })); } catch (err) { toast(err.message, true); }
  };
  const [f, setF] = useState({ plan: t.requested?.plan || (pricing.plans[t.plan] ? t.plan : 'growth'), seats: t.requested?.seats || t.seats, cycle: t.requested?.cycle || t.cycle, currency: t.currency, extraStorageGb: t.requested?.extraStorageGb ?? t.extraStorageGb ?? 0, trialEnds: t.trialEnds || '', paidUntil: t.paidUntil || '', suspended: t.suspended });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const q = quotePrice(pricing, f);
  async function save(e) {
    e.preventDefault();
    try { await api(`platform/tenants/${t.id}`, { method: 'PUT', body: f }); toast('Subscription updated'); onSaved(); } catch (err) { toast(err.message, true); }
  }
  return (
    <Sheet title={t.name} onClose={onClose}>
      <p className="muted">{t.owner?.name} · {t.owner?.email}</p>
      {t.owner && <ContactActions contact={t.owner} />}
      {t.requested && <p className="card notice">Asked for {t.requested.plan} × {t.requested.seats}, {t.requested.cycle}{t.requested.coupon ? `, coupon ${t.requested.coupon}` : ''} · {money(t.requested.amount || 0, t.requested.currency)}{t.requested.utr ? ` · says paid, UTR ${t.requested.utr}. Check your bank first.` : ''}</p>}
      {temp ? <p className="card notice">Temporary password for {temp.email}: <b>{temp.temporary}</b>. Shown once. Ask them to change it.</p> : <button type="button" className="b ghost" onClick={reset}>Reset owner password</button>}
      <form onSubmit={save}>
        <label>Plan<select value={f.plan} onChange={set('plan')}>{Object.entries(pricing.plans).map(([k, p]) => <option key={k} value={k}>{p.name}</option>)}</select></label>
        <label>Seats<input autoComplete="off" type="number" min="1" value={f.seats} onChange={set('seats')} /></label>
        <label>Billing<select value={f.cycle} onChange={set('cycle')}><option value="annual">Annual</option><option value="monthly">Monthly</option></select></label>
        <label>Currency<select value={f.currency} onChange={set('currency')}><option value="inr">INR</option><option value="usd">USD</option></select></label>
        <label>Extra storage (GB, beyond {pricing.plans[f.plan]?.storageGbPerUser} GB per user)<input autoComplete="off" type="number" min="0" value={f.extraStorageGb} onChange={set('extraStorageGb')} /></label>
        <label>Trial ends<input type="date" value={f.trialEnds} onChange={set('trialEnds')} /></label>
        <label>Paid until (set this after you receive payment)<input type="date" value={f.paidUntil} onChange={set('paidUntil')} /></label>
        <label className="inline"><input type="checkbox" checked={f.suspended} onChange={set('suspended')} /> Suspended</label>
        <p><b>{money(q.subtotal, f.currency)}</b> per {f.cycle === 'annual' ? 'year' : 'month'} before GST. Setting a later “Paid until” raises an invoice in your Invoices.</p>
        <button className="b primary block">Save</button>
      </form>
    </Sheet>
  );
}

function PricingEditor() {
  const { user, toast } = useAdmin();
  const { data, loading, error, reload } = useLoad('platform/pricing');
  const [draft, setDraft] = useState(null);
  const value = draft || data?.data;
  if (!value) return <State loading={loading} error={error} onRetry={reload} />;
  const edit = (fn) => { const next = structuredClone(value); fn(next); setDraft(next); };
  const num = (get, setv, labelText) => <label>{labelText}<input autoComplete="off" type="number" step="any" min="0" value={get} onChange={(e) => edit((d) => setv(d, Number(e.target.value)))} /></label>;
  const coupons = Object.entries(value.coupons || {});
  async function save() {
    try { await api('platform/pricing', { method: 'PUT', body: { data: value } }); toast('Prices are live'); setDraft(null); reload(); } catch (e) { toast(e.message, true); }
  }
  return (
    <section className="card">
      <h2>Pricing</h2>
      <div className="tiles">
        {Object.entries(value.plans).map(([k, p]) => (
          <div key={k} className="tile">
            <b>{p.name}</b>
            {num(p.inr, (d, v) => { d.plans[k].inr = v; }, '₹ per user/month')}
            {num(p.usd, (d, v) => { d.plans[k].usd = v; }, '$ per user/month')}
            {num(p.maxUsers, (d, v) => { d.plans[k].maxUsers = v; }, 'Max users')}
            {num(p.recordsPerUser, (d, v) => { d.plans[k].recordsPerUser = v; }, 'Records per user')}
            {num(p.storageGbPerUser, (d, v) => { d.plans[k].storageGbPerUser = v; }, 'GB storage per user')}
          </div>
        ))}
      </div>
      <div className="grid3">
        {num(value.trialDays, (d, v) => { d.trialDays = v; }, 'Trial days')}
        {num(value.graceDays, (d, v) => { d.graceDays = v; }, 'Grace days after a lapse')}
        {num(value.monthlyUplift, (d, v) => { d.monthlyUplift = v; }, 'Monthly multiplier')}
        {num(value.storage.inr, (d, v) => { d.storage.inr = v; }, '₹ per extra GB/month')}
        {num(value.storage.usd, (d, v) => { d.storage.usd = v; }, '$ per extra GB/month')}
        {num(value.gstRate, (d, v) => { d.gstRate = v; }, 'GST % (charged once your GSTIN is in Settings)')}
      </div>
      <h2>Coupons</h2>
      {coupons.map(([code, c]) => (
        <div key={code} className="item-row">
          <b>{code}</b>
          {num(c.pct, (d, v) => { d.coupons[code].pct = v; }, '% off')}
          <label>Valid until<input type="date" value={c.until || ''} onChange={(e) => edit((d) => { d.coupons[code].until = e.target.value; })} /></label>
          <button type="button" className="b ghost danger" onClick={() => edit((d) => { delete d.coupons[code]; })}>Remove</button>
        </div>
      ))}
      <form className="share" onSubmit={(e) => { e.preventDefault(); const code = e.target.code.value.trim().toUpperCase(); if (code) edit((d) => { d.coupons = { ...d.coupons, [code]: { pct: 10, until: '' } }; }); e.target.reset(); }}>
        <input autoComplete="off" name="code" placeholder="New coupon code" aria-label="New coupon code" /><button className="b">Add coupon</button>
      </form>
      {user.role === 'owner' && <div className="save-bar"><button className="b primary" disabled={!draft} onClick={save}>Publish prices</button></div>}
    </section>
  );
}

/** File storage status, and a button to move files still in the database across to R2. */
function StorageCard({ s, onDone }) {
  const { toast } = useAdmin();
  const [busy, setBusy] = useState(false);
  if (!s) return null;
  const move = async () => {
    setBusy(true);
    try { const r = await api('platform/storage/move', { method: 'POST' }); toast(`Moved ${r.moved} files; ${r.left} left`); onDone(); } catch (e) { toast(e.message, true); }
    setBusy(false);
  };
  return (
    <p className={`card notice${s.r2 ? '' : ' warn'}`}>
      {s.r2 ? <>Files are stored in Cloudflare R2: {s.inR2} files, {s.r2Mb} MB.</> : <>R2 is not set up, so uploads are stored in the database. Add the R2 variables in Vercel to switch.</>}
      {s.inDb > 0 && <> {s.inDb} older files ({s.dbMb} MB) are still in the database{s.r2 ? '; they move automatically each night.' : '.'} {s.r2 && <button className="b" disabled={busy} onClick={move}>{busy ? 'Moving…' : 'Move 25 now'}</button>}</>}
    </p>
  );
}

export function Platform() {
  const { user, org, pricing } = useAdmin();
  const allowed = org.isPlatform && MANAGERS.includes(user.role);
  const { data, loading, error, reload } = useLoad(allowed ? 'platform/overview' : null);
  const [tab, setTab] = useState('tenants');
  const [open, setOpen] = useState(null);
  if (!allowed) return <p className="empty">Not available.</p>;
  const m = data?.metrics;
  return (
    <>
      <div className="page-head"><h1>Platform console</h1>
        <div className="seg">{['tenants', 'pricing'].map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{label(t)}</button>)}</div>
      </div>
      {tab === 'pricing' ? <PricingEditor /> : (
        <State loading={loading && !data} error={error} onRetry={reload}>
          {m && (
            <>
              <div className="stats">
                {[['Customers', m.tenants], ['Paying', m.paying], ['In trial', m.trials], ['Trial ended', m.expired], ['Lapsed', m.lapsed], ['MRR', money(m.mrrInr)], ['ARR', money(m.arrInr)], ['USD MRR', money(m.mrrUsd, 'usd')], ['Paying share', `${m.conversion}%`]]
                  .map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}
              </div>
              <StorageCard s={data.storage} onDone={reload} />
              <ul className="rows">
                <li className="row head" aria-hidden="true"><span>Business</span><span>Industry</span><span>Status</span><span>Users</span><span>Records</span><span>MRR</span><span>Last sign-in</span></li>
                {data.tenants.map((t) => (
                  <li key={t.id} className="row" onClick={() => setOpen(t)}>
                    <span>{t.name} {t.requested && <Badge v="new" />}</span>
                    <span data-label="Industry">{INDUSTRIES[t.industry]?.name}</span>
                    <span data-label="Status"><Badge v={t.suspended ? 'cancelled' : t.state} /></span>
                    <span data-label="Users">{t.users}</span>
                    <span data-label="Records">{t.records}</span>
                    <span data-label="MRR">{money(t.mrr, t.currency)}</span>
                    <span data-label="Last sign-in">{day(t.lastSeen)}</span>
                  </li>
                ))}
              </ul>
              {!data.tenants.length && <p className="empty">No customers yet. Share your signup page.</p>}
            </>
          )}
        </State>
      )}
      {open && <TenantSheet t={open} pricing={pricing} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); reload(); }} />}
    </>
  );
}

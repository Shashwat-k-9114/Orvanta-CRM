import { Component, useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { MANAGERS } from '../../shared/schema.js';
import { INDUSTRIES } from '../../shared/industries.js';
import { APPS, appsFor } from '../../shared/specialist.js';
import SpecialistScreen from './Specialist';
import { BRAND } from '../../shared/brand.js';
import { AdminCtx, api, appRegion, day, today, loadSchema, region, useAdmin, RESOURCES, can } from './lib';
import { I, Sheet } from './ui';
import { useLang, LANGUAGES, sentence } from '../i18n/index.js';
import { RecordList, RecordDetail } from './Records';
import { Dashboard, Team, Settings, Billing, AuditLog, Platform } from './Screens';
import Today from './Today';
import Returns from './Returns';
import './admin.css';
import './theme.css';

const GROUPS = ['Industry', 'Sales', 'Operations', 'Stock', 'Finance', 'Setup'];
const GROUP_TITLES = { Industry: 'Your industry', Stock: 'Stock & purchasing' };
const NAV_KEY = 'orvanta-nav';
const savedNav = () => { try { return JSON.parse(localStorage.getItem(NAV_KEY)) || {}; } catch { return {}; } };

/** A section of the menu that folds away. It remembers its state, and opens by itself around the current page. */
function NavGroup({ id, title, startOpen, paths, children }) {
  const { pathname } = useLocation();
  const inside = paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const [open, setOpen] = useState(() => savedNav()[id] ?? startOpen);
  const toggle = () => { const next = !(open || inside); setOpen(next); try { localStorage.setItem(NAV_KEY, JSON.stringify({ ...savedNav(), [id]: next })); } catch { /* private mode */ } };
  return (
    <div className={`nav-group${open || inside ? ' open' : ''}`}>
      <button type="button" aria-expanded={open || inside} onClick={toggle}>{title}<I n="fold" /></button>
      {(open || inside) && children}
    </div>
  );
}

function Menu() {
  const { user, org } = useAdmin();
  const { t } = useLang();
  const manager = MANAGERS.includes(user.role);
  const item = (to, icon, text, end) => <NavLink key={to} to={to} end={end} className="side-link"><I n={icon} /> {t(text)}</NavLink>;
  const work = [
    ...appsFor(INDUSTRIES[org.industry], org.modules?.stock).filter((a) => APPS[a].roles.includes(user.role)).map((a) => [`/app/x/${a}`, APPS[a].icon, APPS[a].label]),
    ...(Object.values(RESOURCES).some((d) => d.clash && !d.clash.weekly) ? [['/app/x/schedule', 'calendar', RESOURCES.stays ? 'Room calendar' : 'Day view']] : []),
  ];
  const sections = GROUPS.map((group) => [group, Object.entries(RESOURCES).filter(([key, d]) => d.group === group && !d.hidden && can(user.role, key, 'read'))]).filter(([, items]) => items.length);
  const reports = [['/app/numbers', 'chart', 'Numbers'], ['/app/x/report', 'receipt', 'Day report'],
    ...([...MANAGERS, 'accounts'].includes(user.role) ? [['/app/returns', 'quote', region().india ? 'GST & Tally' : 'Tax report']] : []),
    ...(manager ? [['/app/x/import', 'up', 'Import & backup']] : [])];
  const account = [['/app/team', 'users', 'Team'], ['/app/billing', 'wallet', 'Plan & billing'], ...(manager ? [['/app/activity', 'clock', 'Activity log']] : []), ['/app/settings', 'gear', 'Settings']];
  return (
    <>
      {item('/app', 'home', 'Today', true)}
      {org.isPlatform && manager && item('/app/platform', 'chart', 'Platform console')}
      {work.map(([to, icon, text]) => item(to, icon, text))}
      {sections.map(([group, items], i) => (
        <NavGroup key={group} id={group} title={t(GROUP_TITLES[group] || group)} startOpen={i < 2} paths={items.map(([key]) => `/app/r/${key}`)}>
          {items.map(([key, d]) => <NavLink key={key} to={`/app/r/${key}`} className="side-link"><I n={d.icon} /> {d.label}</NavLink>)}
        </NavGroup>
      ))}
      <NavGroup id="Reports" title={t('Reports')} startOpen={false} paths={reports.map(([to]) => to)}>{reports.map((r) => item(...r))}</NavGroup>
      <NavGroup id="Account" title={t('Account')} startOpen={false} paths={account.map(([to]) => to)}>{account.map((r) => item(...r))}</NavGroup>
    </>
  );
}

/** The language of the screens, for the person reading them. */
function LanguagePicker() {
  const { lang, setLang, t } = useLang();
  return (
    <label className="lang-pick"><I n="globe" /><span aria-hidden="true">{LANGUAGES[lang].short}</span>
      <select aria-label={t('Language')} value={lang} onChange={(e) => setLang(e.target.value)}>{Object.entries(LANGUAGES).map(([k, l]) => <option key={k} value={k} lang={k}>{l.name}</option>)}</select>
    </label>
  );
}

function GlobalSearch() {
  const { t } = useLang();
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const navigate = useNavigate();
  const box = useRef(null);
  // Ctrl+K or ⌘K goes to search from anywhere.
  useEffect(() => {
    const key = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); box.current?.focus(); } else if (e.key === 'Escape') setResults(null); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    if (q.trim().length < 2) { setResults(null); return undefined; }
    const t = setTimeout(() => api(`search?q=${encodeURIComponent(q)}`).then((r) => setResults(r.items)).catch(() => setResults([])), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="global-search">
      <I n="search" />
      <input autoComplete="off" ref={box} type="search" placeholder={t('Search everything…')} aria-label="Search everything" value={q} onChange={(e) => setQ(e.target.value)} />
      {results && (
        <ul>
          {results.map((r) => <li key={r.id}><button onClick={() => { setQ(''); navigate(`/app/r/${r.type}/${r.id}`); }}><b>{r.title}</b><span>{RESOURCES[r.type].one} {r.sub}</span></button></li>)}
          {!results.length && <li className="muted">{t('No matches')}</li>}
        </ul>
      )}
    </div>
  );
}

/** Asks a new account to confirm its email, when the platform can send email. */
function EmailBanner() {
  const { user, email, toast } = useAdmin();
  const [sent, setSent] = useState(false);
  if (!email || user.emailVerified) return null;
  const send = () => api('auth/verify-send', { method: 'POST', body: {} }).then(() => { setSent(true); toast(`Link sent to ${user.email}`); }).catch((e) => toast(e.message, true));
  return (
    <div className="plan-banner" role="status">
      <span>Please confirm your email: open the link we sent to <b>{user.email}</b>. It lets us send password resets to you.</span>
      <button className="b" disabled={sent} onClick={send}>{sent ? 'Sent' : 'Send the link again'}</button>
    </div>
  );
}

/** Trial days left, a lapsed payment, read-only access or a closing account, on every screen. */
function PlanBanner() {
  const { entitlement: e, org } = useAdmin();
  if (org.isPlatform) return null;
  if (org.deleteOn) return <div className="plan-banner stop" role="status"><span>Everything in this workspace will be erased on {day(org.deleteOn)}.</span><Link className="b primary" to="/app/settings">Change my mind</Link></div>;
  const left = e.state === 'trial' && org.trialEnds ? Math.max(0, Math.round((Date.parse(org.trialEnds) - Date.parse(today())) / 86400000)) : null;
  if (e.state === 'trial' && left > 5) return null;
  const text = e.readOnly
    ? (e.state === 'expired' ? 'Your free trial has ended. Your data is safe: you can view and export it. Choose a plan to keep working.' : 'Your subscription has ended. Your data is safe and read-only until you renew.')
    : e.state === 'grace' ? `Your subscription ended. Renew by ${day(e.graceEnds)} to avoid the account becoming read-only.`
      : `Your free trial ends in ${left} day${left === 1 ? '' : 's'}.`;
  return <div className={`plan-banner${e.readOnly ? ' stop' : ''}`} role="status"><span>{text}</span><Link className="b primary" to="/app/billing">{e.readOnly ? 'Choose a plan' : 'See plans'}</Link></div>;
}

/** One broken screen shows a message instead of blanking the whole app. */
class ScreenGuard extends Component {
  constructor(props) { super(props); this.state = { failed: null }; }
  static getDerivedStateFromError(error) { return { failed: error }; }
  componentDidCatch(error) { console.error('[KnightArc] screen failed', error); }
  componentDidUpdate(prev) { if (prev.path !== this.props.path && this.state.failed) this.setState({ failed: null }); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="empty error" role="alert">
        <p><b>This screen could not be shown.</b> Your data is safe. Try again, or go back to Today.</p>
        <p><button className="b" onClick={() => this.setState({ failed: null })}>Try again</button> <Link className="b ghost" to="/app">Back to Today</Link></p>
      </div>
    );
  }
}

/** Black or white text, whichever reads better on a customer's own colour. */
const inkOn = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#000' : '#fff'; };

function Shell({ signOut }) {
  const { user, org } = useAdmin();
  const { t } = useLang();
  const [menu, setMenu] = useState(false);
  const [add, setAdd] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setMenu(false); setAdd(false); window.scrollTo(0, 0); }, [pathname]);
  const quick = Object.keys(RESOURCES).filter((t) => (RESOURCES[t].group === 'Industry' || ['leads', 'customers', 'tasks', 'quotations', 'orders', 'invoices', 'payments'].includes(t)) && can(user.role, t, 'write'));
  return (
    <div className="admin" style={org.brand.color ? { '--act': org.brand.color, '--act-ink': inkOn(org.brand.color) } : undefined}>
      <aside className="side">
        <Link to="/app" className="brand">{org.brand.logo ? <img src={org.brand.logo} alt="" /> : <img src="/icon.svg" alt="" />}<span>{org.name}</span></Link>
        <Menu />
        {!org.brand.logo && <p className="powered">{BRAND.name}</p>}
      </aside>
      <div className="main">
        <header className="topbar"><GlobalSearch /><LanguagePicker /><Link to="/app/settings" className="avatar" aria-label="Settings">{user.name[0]}</Link></header>
        <main className="content">
          <PlanBanner />
          <EmailBanner />
          <ScreenGuard path={pathname}>
          <Routes>
            <Route index element={<Today />} />
            <Route path="numbers" element={<Dashboard />} />
            <Route path="r/:type" element={<RecordList />} />
            <Route path="r/:type/:id" element={<RecordDetail />} />
            <Route path="x/:app" element={<SpecialistScreen />} />
            <Route path="team" element={<Team />} />
            <Route path="settings" element={<Settings onSignOut={signOut} />} />
            <Route path="billing" element={<Billing />} />
            <Route path="activity" element={<AuditLog />} />
            <Route path="platform" element={<Platform />} />
            <Route path="returns" element={<Returns />} />
            <Route path="*" element={<p className="empty">Page not found. <Link to="/app">Dashboard</Link></p>} />
          </Routes>
          </ScreenGuard>
        </main>
      </div>
      <nav className="tabbar" aria-label="Quick navigation">
        <NavLink to="/app" end><I n="home" /><span>{t('Today')}</span></NavLink>
        <NavLink to="/app/r/leads"><I n="inbox" /><span>{RESOURCES.leads.label.split(' ')[0]}</span></NavLink>
        <button className="fab" onClick={() => setAdd(true)} aria-label="Create new"><I n="plus" /></button>
        {(() => {
          // The fourth tab is the screen this trade uses all day.
          const app = appsFor(INDUSTRIES[org.industry], org.modules?.stock).find((a) => APPS[a].roles.includes(user.role));
          const [to, icon, text] = RESOURCES.stays ? ['/app/x/schedule', 'calendar', 'Calendar']
            : app ? [`/app/x/${app}`, APPS[app].icon, { counter: 'Billing', kitchen: 'Tables', production: 'Production', fees: 'Fees', stock: 'Stock', inventory: 'Stock', field: 'Field', attendance: 'Register', exams: 'Marks', classes: 'Classes' }[app]]
              : ['/app/r/orders', 'case', RESOURCES.orders.label.split(' ')[0]];
          return <NavLink to={to}><I n={icon} /><span>{t(text)}</span></NavLink>;
        })()}
        <button onClick={() => setMenu(true)}><I n="menu" /><span>{t('Menu')}</span></button>
      </nav>
      <button className="fab desk" onClick={() => setAdd(true)} aria-label="Create new"><I n="plus" /></button>
      {menu && <Sheet title={t('Menu')} onClose={() => setMenu(false)}><div className="sheet-menu" onClick={(e) => e.target.closest('a') && setMenu(false)}><Menu /></div></Sheet>}
      {add && (
        <Sheet title={t('Create new')} onClose={() => setAdd(false)}>
          <div className="quick">{quick.map((k) => <Link key={k} to={`/app/r/${k}/new`} onClick={() => setAdd(false)}><I n={RESOURCES[k].icon} />{RESOURCES[k].one}</Link>)}</div>
        </Sheet>
      )}
    </div>
  );
}

export default function App() {
  appRegion();
  const { lang } = useLang();
  const [session, setSession] = useState({ loading: true });
  const [users, setUsers] = useState([]);
  const [toasts, setToasts] = useState([]);

  const load = useCallback(async () => {
    try {
      const status = await api('auth/status');
      if (!status.user) { setSession({ out: true }); return; }
      const me = await api('me');
      loadSchema(me.org);
      setSession(me);
      setUsers((await api('users')).items);
    } catch (e) { setSession({ error: e.message }); }
  }, []);

  useEffect(() => {
    load();
    const out = () => setSession({ out: true });
    window.addEventListener('ka-signed-out', out);
    return () => window.removeEventListener('ka-signed-out', out);
  }, [load]);

  const toast = useCallback((text, bad) => {
    const id = Math.random();
    setToasts((t) => [...t, { id, text: sentence(text), bad }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), bad ? 6000 : 3000);
  }, []);

  const signOut = () => api('auth/logout', { method: 'POST', body: {} }).finally(() => window.location.assign('/login'));

  // Headings are built in the reader's language, so a change of language rebuilds them before the next paint.
  const shown = useRef(lang);
  if (shown.current !== lang && session.org) { shown.current = lang; loadSchema(session.org); }

  if (session.loading) return <div className="admin empty"><span className="spin" /></div>;
  if (session.out) return <Navigate to="/login" replace />;
  if (session.error) return <div className="admin empty error">{session.error} <button className="b" onClick={load}>Retry</button> <button className="b ghost" onClick={signOut}>Sign out</button></div>;

  return (
    <AdminCtx.Provider value={{ ...session, users, toast, refresh: load }}>
      <Shell key={lang} signOut={signOut} />
      <div className="toasts" aria-live="polite">{toasts.map((t) => <div key={t.id} className={t.bad ? 'bad' : ''}>{t.text}</div>)}</div>
    </AdminCtx.Provider>
  );
}

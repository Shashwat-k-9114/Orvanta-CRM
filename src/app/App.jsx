import { Component, useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { buildSchema, MANAGERS } from '../../shared/schema.js';
import { INDUSTRIES } from '../../shared/industries.js';
import { APPS, appsFor } from '../../shared/specialist.js';
import SpecialistScreen from './Specialist';
import { BRAND } from '../../shared/brand.js';
import { AdminCtx, api, useAdmin, RESOURCES, can } from './lib';
import { I, Sheet } from './ui';
import { useLang } from './i18n';
import { RecordList, RecordDetail } from './Records';
import { Dashboard, Team, Settings, Billing, AuditLog, Platform } from './Screens';
import Today from './Today';
import Returns from './Returns';
import './admin.css';
import './theme.css';

const GROUPS = ['Industry', 'Sales', 'Operations', 'Stock', 'Finance', 'Setup'];
const GROUP_TITLES = { Industry: 'Your industry', Stock: 'Stock & purchasing' };

function Menu() {
  const { user, org } = useAdmin();
  const { t } = useLang();
  return (
    <>
      <NavLink to="/app" end className="side-link"><I n="home" /> {t('Today')}</NavLink>
      <NavLink to="/app/numbers" className="side-link"><I n="chart" /> {t('Numbers')}</NavLink>
      {org.isPlatform && MANAGERS.includes(user.role) && <NavLink to="/app/platform" className="side-link"><I n="chart" /> {t('Platform console')}</NavLink>}
      <h3>{t('Work')}</h3>
      {appsFor(INDUSTRIES[org.industry], org.modules?.stock).filter((a) => APPS[a].roles.includes(user.role)).map((a) => <NavLink key={a} to={`/app/x/${a}`} className="side-link"><I n={APPS[a].icon} /> {t(APPS[a].label)}</NavLink>)}
      {Object.values(RESOURCES).some((d) => d.clash && !d.clash.weekly) && <NavLink to="/app/x/schedule" className="side-link"><I n="calendar" /> {t(RESOURCES.stays ? 'Room calendar' : 'Day view')}</NavLink>}
      <NavLink to="/app/x/report" className="side-link"><I n="chart" /> {t('Day report')}</NavLink>
      {MANAGERS.includes(user.role) && <NavLink to="/app/x/import" className="side-link"><I n="up" /> {t('Import & backup')}</NavLink>}
      {[...MANAGERS, 'accounts'].includes(user.role) && <NavLink to="/app/returns" className="side-link"><I n="receipt" /> {t('GST & Tally')}</NavLink>}
      {GROUPS.map((group) => {
        const items = Object.entries(RESOURCES).filter(([key, d]) => d.group === group && !d.hidden && can(user.role, key, 'read'));
        return items.length ? (
          <div key={group}>
            <h3>{t(GROUP_TITLES[group] || group)}</h3>
            {items.map(([key, d]) => <NavLink key={key} to={`/app/r/${key}`} className="side-link"><I n={d.icon} /> {t(d.label)}</NavLink>)}
          </div>
        ) : null;
      })}
      <h3>{t('Account')}</h3>
      <NavLink to="/app/team" className="side-link"><I n="users" /> {t('Team')}</NavLink>
      <NavLink to="/app/billing" className="side-link"><I n="wallet" /> {t('Plan & billing')}</NavLink>
      {MANAGERS.includes(user.role) && <NavLink to="/app/activity" className="side-link"><I n="clock" /> {t('Activity log')}</NavLink>}
      <NavLink to="/app/settings" className="side-link"><I n="gear" /> {t('Settings')}</NavLink>
    </>
  );
}

function GlobalSearch() {
  const { t } = useLang();
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const navigate = useNavigate();
  useEffect(() => {
    if (q.trim().length < 2) { setResults(null); return undefined; }
    const t = setTimeout(() => api(`search?q=${encodeURIComponent(q)}`).then((r) => setResults(r.items)).catch(() => setResults([])), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="global-search">
      <I n="search" />
      <input type="search" placeholder={t('Search everything…')} aria-label="Search everything" value={q} onChange={(e) => setQ(e.target.value)} />
      {results && (
        <ul>
          {results.map((r) => <li key={r.id}><button onClick={() => { setQ(''); navigate(`/app/r/${r.type}/${r.id}`); }}><b>{r.title}</b><span>{RESOURCES[r.type].one} {r.sub}</span></button></li>)}
          {!results.length && <li className="muted">{t('No matches')}</li>}
        </ul>
      )}
    </div>
  );
}

/** Trial days left, a lapsed payment, or read-only access, on every screen. */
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

function PlanBanner() {
  const { entitlement: e, org } = useAdmin();
  if (org.isPlatform) return null;
  const left = e.state === 'trial' && org.trialEnds ? Math.max(0, Math.ceil((Date.parse(`${org.trialEnds}T23:59:59+05:30`) - Date.now()) / 86400000)) : null;
  if (e.state === 'trial' && left > 5) return null;
  const text = e.readOnly
    ? (e.state === 'expired' ? 'Your free trial has ended. Your data is safe: you can view and export it. Choose a plan to keep working.' : 'Your subscription has ended. Your data is safe and read-only until you renew.')
    : e.state === 'grace' ? `Your subscription ended. Renew by ${e.graceEnds} to avoid the account becoming read-only.`
      : `Your free trial ends in ${left} day${left === 1 ? '' : 's'}.`;
  return <div className={`plan-banner${e.readOnly ? ' stop' : ''}`} role="status"><span>{text}</span><Link className="b primary" to="/app/billing">{e.readOnly ? 'Choose a plan' : 'See plans'}</Link></div>;
}

/** One broken screen shows a message instead of blanking the whole app. */
class ScreenGuard extends Component {
  constructor(props) { super(props); this.state = { failed: null }; }
  static getDerivedStateFromError(error) { return { failed: error }; }
  componentDidCatch(error) { console.error('[Orvanta] screen failed', error); }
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

function Shell({ signOut }) {
  const { user, org } = useAdmin();
  const { t, lang } = useLang();
  useEffect(() => { document.documentElement.lang = lang === 'hi' ? 'hi' : 'en-IN'; }, [lang]);
  const [menu, setMenu] = useState(false);
  const [add, setAdd] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setMenu(false); setAdd(false); window.scrollTo(0, 0); }, [pathname]);
  const quick = Object.keys(RESOURCES).filter((t) => (RESOURCES[t].group === 'Industry' || ['leads', 'customers', 'tasks', 'quotations', 'orders', 'invoices', 'payments'].includes(t)) && can(user.role, t, 'write'));
  return (
    <div className="admin" style={org.brand.color ? { '--green': org.brand.color } : undefined}>
      <aside className="side">
        <Link to="/app" className="brand">{org.brand.logo ? <img src={org.brand.logo} alt="" /> : <img src="/icon.svg" alt="" />}<span>{org.name}</span></Link>
        <Menu />
        {!org.brand.logo && <p className="powered">{BRAND.name}</p>}
      </aside>
      <div className="main">
        <header className="topbar"><GlobalSearch /><Link to="/app/settings" className="avatar" aria-label="Settings">{user.name[0]}</Link></header>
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
        <NavLink to="/app/r/leads"><I n="inbox" /><span>{t(RESOURCES.leads.label).split(' ')[0]}</span></NavLink>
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
          <div className="quick">{quick.map((k) => <Link key={k} to={`/app/r/${k}/new`} onClick={() => setAdd(false)}><I n={RESOURCES[k].icon} />{t(RESOURCES[k].one)}</Link>)}</div>
        </Sheet>
      )}
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState({ loading: true });
  const [users, setUsers] = useState([]);
  const [toasts, setToasts] = useState([]);

  const load = useCallback(async () => {
    try {
      const status = await api('auth/status');
      if (!status.user) { setSession({ out: true }); return; }
      const me = await api('me');
      for (const key of Object.keys(RESOURCES)) delete RESOURCES[key];
      Object.assign(RESOURCES, buildSchema(me.org.industry, { stock: me.org.modules?.stock }));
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
    setToasts((t) => [...t, { id, text, bad }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), bad ? 6000 : 3000);
  }, []);

  const signOut = () => api('auth/logout', { method: 'POST', body: {} }).finally(() => window.location.assign('/login'));

  if (session.loading) return <div className="admin empty"><span className="spin" /></div>;
  if (session.out) return <Navigate to="/login" replace />;
  if (session.error) return <div className="admin empty error">{session.error} <button className="b" onClick={load}>Retry</button> <button className="b ghost" onClick={signOut}>Sign out</button></div>;

  return (
    <AdminCtx.Provider value={{ ...session, users, toast, refresh: load }}>
      <Shell signOut={signOut} />
      <div className="toasts" aria-live="polite">{toasts.map((t) => <div key={t.id} className={t.bad ? 'bad' : ''}>{t.text}</div>)}</div>
    </AdminCtx.Provider>
  );
}

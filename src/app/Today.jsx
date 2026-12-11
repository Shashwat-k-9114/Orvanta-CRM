// The home screen: what to do now, as cards you can swipe.
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, useAdmin, useLoad, inr, phoneDigits, RESOURCES, can } from './lib';
import { I, State } from './ui';
import { useLang } from './i18n';
import { Knight } from '../site/Knight';

const KINDS = { all: 'Everything', money: 'Money', sales: 'Sales', care: 'People', stock: 'Stock', work: 'Tasks' };
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

function Ring({ done, left, t }) {
  const share = done + left ? done / (done + left) : 1;
  return (
    <div className="ring" style={{ '--share': share }} role="img" aria-label={`${done} done, ${left} left`}>
      <div><b>{done}</b><small>{t('done today')}</small></div>
    </div>
  );
}

function MoveCard({ move, lang, t, onAct }) {
  const [drag, setDrag] = useState(0);
  const [gone, setGone] = useState('');
  const start = useRef(null);
  const { org, toast } = useAdmin();
  const phone = phoneDigits(move.contact?.phone);
  const message = move.message?.[lang] || '';
  const title = (lang === 'hi' && move.hi?.title) || move.title;
  const why = (lang === 'hi' && move.hi?.why) || move.why;

  const act = (action) => { setGone(action); setTimeout(() => onAct(move, action), 260); };
  const down = (e) => { if (e.pointerType !== 'mouse' && !e.target.closest('a,button')) start.current = { x: e.clientX, y: e.clientY }; };
  const moveTo = (e) => {
    if (!start.current) return;
    const dx = e.clientX - start.current.x;
    if (Math.abs(dx) > Math.abs(e.clientY - start.current.y)) setDrag(dx);
  };
  const up = () => {
    if (drag > 110) act('done');
    else if (drag < -110) act('snooze');
    else setDrag(0);
    start.current = null;
  };
  const log = (kind) => move.contact?.links && api('r/activities', { method: 'POST', body: { kind, summary: `${move.title}${kind === 'whatsapp' ? `: ${message}` : ''}`.slice(0, 900), ...Object.fromEntries(Object.entries(move.contact.links).filter(([, v]) => v)) } }).catch(() => {});

  return (
    <li className={`move k-${move.kind}${gone ? ` gone-${gone}` : ''}`}>
      <span className="swipe-hint done" style={{ opacity: Math.max(0, drag) / 110 }}>{t('Done')}</span>
      <span className="swipe-hint later" style={{ opacity: Math.max(0, -drag) / 110 }}>{t('Later')}</span>
      <div className="move-face" style={drag ? { transform: `translateX(${drag}px) rotate(${drag / 40}deg)`, transition: 'none' } : undefined}
        onPointerDown={down} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={up}>
        <span className="move-mark" aria-hidden="true" />
        <div className="move-body">
          <Link to={move.to}>{title}</Link>
          <p>{why}</p>
          {message && <p className="move-msg" lang={lang === 'hi' ? 'hi' : 'en'} title={t('Message preview')}>“{message}”</p>}
        </div>
        {move.amount > 0 && <strong className="move-amount">{inr(move.amount)}</strong>}
        <div className="move-actions">
          {phone && message && org.connected?.whatsapp && <button className="mv wa" onClick={() => api('connectors/whatsapp/send', { method: 'POST', body: { to: phone, text: message, ...move.contact.links } }).then(() => { toast(t('Sent on WhatsApp')); act('done'); }).catch((e) => toast(e.message, true))}><I n="wa" /> {t('Send')}</button>}
          {phone && message && !org.connected?.whatsapp && <a className="mv wa" href={`https://wa.me/${phone}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" onClick={() => log('whatsapp')}><I n="wa" /> {t('WhatsApp')}</a>}
          {phone && <a className="mv" href={`tel:+${phone}`} onClick={() => log('call')} aria-label={`Call ${move.contact.name}`}><I n="phone" /> {t('Call')}</a>}
          {!phone && <Link className="mv wa" to={move.to}>{t('Open')}</Link>}
          <button className="mv" onClick={() => act('done')}><I n="check" /> {t('Done')}</button>
          <button className="mv quiet" onClick={() => act('snooze')}>{t('Later')}</button>
        </div>
      </div>
    </li>
  );
}

const Confetti = () => (
  <div className="confetti" aria-hidden="true">
    {Array.from({ length: 36 }, (_, i) => <i key={i} style={{ left: `${(i * 29) % 100}%`, animationDelay: `${(i % 9) * 0.07}s`, background: ['#1b2140', '#c8102e', '#0e5e4a', '#f2c230'][i % 4] }} />)}
  </div>
);

export default function Today() {
  const { user, org, toast } = useAdmin();
  const { data, loading, error, reload } = useLoad('moves');
  const [filter, setFilter] = useState('all');
  const { lang, t, setLang } = useLang();
  const [hidden, setHidden] = useState([]);
  const [completed, setCompleted] = useState([]);
  const [last, setLast] = useState(null);
  const [party, setParty] = useState(false);

  const items = useMemo(() => (data?.items || []).filter((m) => !hidden.includes(m.key)), [data, hidden]);
  const shown = items.filter((m) => filter === 'all' || m.kind === filter);
  const done = (data?.doneToday || 0) + completed.filter((k) => hidden.includes(k)).length;
  const stake = items.filter((m) => m.kind === 'money').reduce((s, m) => s + m.amount, 0);
  const pickLang = (v) => setLang(v);

  async function act(move, action) {
    setHidden((h) => [...h, move.key]);
    setLast(move);
    if (action === 'done') setCompleted((c) => [...c, move.key]);
    if (action === 'done' && items.length === 1) { setParty(true); setTimeout(() => setParty(false), 2600); }
    try { await api('moves', { method: 'POST', body: { key: move.key, action } }); } catch (e) { toast(e.message, true); setHidden((h) => h.filter((k) => k !== move.key)); }
  }
  async function undo() {
    await api('moves', { method: 'POST', body: { key: last.key, action: 'undo' } }).catch((e) => toast(e.message, true));
    setHidden((h) => h.filter((k) => k !== last.key));
    setCompleted((c) => c.filter((k) => k !== last.key));
    setLast(null);
    reload();
  }

  return (
    <div className="today">
      <section className="today-hero">
        <div>
          <p className="today-greet"><span className="today-mark" aria-hidden="true"><Knight size={18} ink="#ecebd2" eye="#14301f" /></span>{t(greeting())}, {user.name.split(' ')[0]}</p>
          <h1>{!data ? t('Finding your next moves…') : !items.length ? t('All clear. Beautiful.') : stake > 0 ? <><em>{inr(stake)}</em> {t('is waiting to be collected')}</> : <><em>{items.length}</em> {t(items.length > 1 ? 'moves to make today' : 'move to make today')}</>}</h1>
          <div className="hero-chips">
            {data?.collectedWeek !== null && data && <span>{inr(data.collectedWeek)} {t('collected this week')}</span>}
            <Link to="/app/numbers">{t('See all numbers')}</Link>
          </div>
        </div>
        <Ring done={done} left={items.length} t={t} />
      </section>

      <State loading={loading && !data} error={error} onRetry={reload}>
        <div className="today-bar">
          <div className="filters" role="group" aria-label="Filter moves">
            {Object.entries(KINDS).map(([k, text]) => {
              const n = k === 'all' ? items.length : items.filter((m) => m.kind === k).length;
              return n || k === 'all' ? <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{t(text)} <i>{n}</i></button> : null;
            })}
          </div>
          <div className="filters" role="group" aria-label="Language for this screen and messages" title={t('Language')}>
            <button aria-pressed={lang === 'en'} onClick={() => pickLang('en')} lang="en">EN</button>
            <button aria-pressed={lang === 'hi'} onClick={() => pickLang('hi')} lang="hi">हिं</button>
          </div>
        </div>
        <ul className="moves">{shown.map((m) => <MoveCard key={m.key} move={m} lang={lang} t={t} onAct={act} />)}</ul>
        {last && <button className="undo" onClick={undo}>{t('Undo')} “{(lang === 'hi' && last.hi?.title) || last.title}”</button>}
        {data && !items.length && (
          <section className="clear">
            <p>{t('Nothing is waiting. Add something and it will show up here when it needs you.')}</p>
            <div>
              {['leads', 'customers', 'orders', 'tasks'].filter((t) => can(user.role, t, 'write')).map((t) => <Link key={t} className="mv" to={`/app/r/${t}/new`}><I n="plus" /> {RESOURCES[t].one}</Link>)}
              <Link className="mv" to="/app/x/import">{t('Import a spreadsheet')}</Link>
            </div>
          </section>
        )}
        {items.length > 0 && <p className="swipe-tip">{lang === 'hi' ? t('swipe-tip', { org: org.name }) : <>On a phone, swipe right when done, left for later. “{org.name}” is signed in the messages; you press send.</>}</p>}
      </State>
      {party && <Confetti />}
    </div>
  );
}

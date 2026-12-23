// A working, self-contained version of the app for one industry. Sample data, nothing saved or sent.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { INDUSTRIES } from '../../shared/industries.js';
import { CAMPAIGNS, GROUPS } from '../../shared/campaigns.js';
import { NAMES, ITEMS, COUNTER, TRADE, MESSAGES } from '../../shared/sandbox.js';

import { region, sampleText } from '../../shared/region.js';
import { tradeName } from '../../shared/localise.js';
const rs = (n) => (region().india ? `₹${Math.round(n).toLocaleString('en-IN')}` : sampleText(`₹${Math.round(n)}`));
const first = (name) => String(name).split(' ')[0];

function nameIn(title, fallback) {
  const m = title.match(/(?:from|with|Confirm|Wish|due:|Visit|Call)\s+([A-Z][\w’]+(?:\s[A-Z][\w’]+)?)/);
  return m ? m[1].replace(/’s$/, '') : fallback;
}

function startMoves(c) {
  return c.moves.map((m, i) => {
    const name = nameIn(m.title, c.to);
    const v = { name, biz: c.sign.replace(/\b\w+/g, (w) => w[0] + w.slice(1).toLowerCase()), me: c.person.split(' ').at(-1), amount: rs(m.amount), what: m.why.toLowerCase() };
    const kind = m.kind === 'money' ? 'due' : m.kind === 'sales' ? 'follow' : ['booking', 'date'].includes(m.kind) ? 'remind' : m.kind === 'care' ? 'wish' : null;
    return { id: `m${i}`, ...m, to: name, message: kind && { en: MESSAGES[kind].en(v), hi: MESSAGES[kind].hi(v) } };
  });
}

const Check = () => <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/* ---------- Today ---------- */
function Today({ state, act, biz }) {
  const [open, setOpen] = useState(null);
  const [lang, setLang] = useState('en');
  const [sent, setSent] = useState(false);
  const left = state.moves.filter((m) => !m.done);
  const send = () => {
    setSent(true);
    setTimeout(() => { act.finish(open.id); setOpen(null); setSent(false); }, 900);
  };
  if (open) {
    return (
      <div className="sb-chat">
        <div className="sb-chat-head"><button type="button" className="sb-link" onClick={() => setOpen(null)}>Back to the list</button><b>{open.to}</b></div>
        <div className="sb-chat-body">
          <p className={`sb-bubble${sent ? ' sent' : ''}`} lang={lang}>{open.message[lang]}<span className="ticks" aria-hidden="true"><Check /><Check /></span></p>
        </div>
        <div className="sb-chat-foot">
          <div className="sb-seg" role="group" aria-label="Message language"><button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button><button type="button" aria-pressed={lang === 'hi'} onClick={() => setLang('hi')}>हिंदी</button></div>
          <button type="button" className="sb-btn wa" disabled={sent} onClick={send}>{sent ? 'Sent' : 'Send on WhatsApp'}</button>
        </div>
        <p className="sb-note">In the real app this opens WhatsApp with the message filled in. You press send there.</p>
      </div>
    );
  }
  return (
    <>
      <p className="sb-lead">{left.length ? `${left.length} thing${left.length > 1 ? 's' : ''} need you this morning, most urgent first.` : `All clear at ${biz}. That is a morning done.`}</p>
      <ul className="sb-list">
        {left.map((m) => (
          <li key={m.id} className={`sb-move k-${m.kind}`}>
            <span className="sb-bar" aria-hidden="true" />
            <div><b>{sampleText(m.title)}</b><small>{m.why}</small></div>
            {m.amount > 0 && <strong className="sb-amt">{rs(m.amount)}</strong>}
            <div className="sb-acts">
              {m.message && <button type="button" className="sb-btn wa" onClick={() => setOpen(m)}>WhatsApp</button>}
              {m.kind === 'stock' && <button type="button" className="sb-btn" onClick={() => act.finish(m.id, 'Purchase order drafted for the supplier')}>Draft order</button>}
              <button type="button" className="sb-btn ghost" onClick={() => act.finish(m.id)}>Done</button>
              <button type="button" className="sb-link" onClick={() => act.later(m.id)}>Later</button>
            </div>
          </li>
        ))}
      </ul>
      {!left.length && <button type="button" className="sb-btn ghost" onClick={act.reset}>Start the morning again</button>}
    </>
  );
}

/* ---------- Pipeline ---------- */
function Pipeline({ state, act, p }) {
  const stages = p.stages.filter((s) => !/lost|cancel|churn|dropped/.test(s));
  const label = (s) => s.replace(/-/g, ' ');
  const last = stages.length - 1;
  return (
    <>
      <div className="sb-row">
        <p className="sb-lead">Your {p.terms.leads[0].toLowerCase()}, in your own stages. Move one along.</p>
        <button type="button" className="sb-btn" onClick={act.newLead}>New enquiry arrives</button>
      </div>
      <div className="sb-board">
        {stages.map((s, i) => {
          const here = state.leads.filter((l) => l.stage === i);
          return (
            <section key={s} className={i === last ? 'won' : ''}>
              <h4>{label(s)}<span>{here.length}</span></h4>
              {here.map((l) => (
                <article key={l.id} className={l.fresh ? 'fresh' : ''}>
                  <b>{l.name}</b><small>{rs(l.value)}</small>
                  {i < last && <button type="button" className="sb-link" onClick={() => act.advance(l.id, i + 1 === last)}>Move to {label(stages[i + 1])}</button>}
                </article>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}

/* ---------- Bill or quote ---------- */
function FakeCode() {
  const cells = Array.from({ length: 121 }, (_, i) => ((i * 37 + (i % 7) * 11) % 5 < 2));
  return (
    <figure className="sb-qr" aria-label="Sample payment code, not payable">
      <svg viewBox="0 0 11 11" width="120" height="120" shapeRendering="crispEdges">{cells.map((on, i) => on && <rect key={i} x={i % 11} y={Math.floor(i / 11)} width="1" height="1" />)}<rect x="0" y="0" width="3" height="3" /><rect x="8" y="0" width="3" height="3" /><rect x="0" y="8" width="3" height="3" /></svg>
      <figcaption>Sample code, not payable</figcaption>
    </figure>
  );
}

function Sell({ slug, c, act, p }) {
  const items = ITEMS[slug];
  const counter = COUNTER.includes(slug);
  const [lines, setLines] = useState({});
  const [mode, setMode] = useState('upi');
  const [done, setDone] = useState(null);
  const [accepted, setAccepted] = useState(false);
  const total = items.reduce((s, [n, price]) => s + (lines[n] || 0) * price, 0);
  const bump = (n, d) => setLines((l) => ({ ...l, [n]: Math.max(0, (l[n] || 0) + d) }));
  const noun = counter ? 'bill' : p.terms.quotes[1].toLowerCase();
  const Noun = noun[0].toUpperCase() + noun.slice(1);
  if (done) {
    return (
      <div className="sb-doc">
        <header><b>{c.sign}</b><span>{counter ? 'Bill BL/0001' : `${Noun} QT/0001`}</span></header>
        <p>For {counter && mode !== 'credit' ? 'walk-in customer' : c.to}</p>
        <table><tbody>{items.filter(([n]) => lines[n]).map(([n, price]) => <tr key={n}><td>{n}</td><td>{lines[n]} x {rs(price)}</td><td>{rs(lines[n] * price)}</td></tr>)}</tbody></table>
        <p className="sb-total">Total {rs(total)}</p>
        {counter && <p>{mode === 'credit' ? 'Payment due. Added to your morning list.' : `Paid by ${mode === 'upi' ? (region().india ? 'UPI' : 'card') : 'cash'}.`}</p>}
        {!counter && (accepted
          ? <p className="sb-ok">Accepted by {c.to}. It is now an order, and the advance is on your morning list.</p>
          : <div className="sb-client"><p>This is what {c.to} sees on their phone.</p><button type="button" className="sb-btn" onClick={() => { setAccepted(true); act.accepted(total); }}>Accept {noun}</button></div>)}
        <button type="button" className="sb-link" onClick={() => { setDone(null); setLines({}); setAccepted(false); }}>Make another {noun}</button>
      </div>
    );
  }
  return (
    <div className="sb-sell">
      <div>
        <p className="sb-lead">{counter ? 'Tap what the customer is buying.' : `Build a ${noun} for ${c.to}.`}</p>
        <div className="sb-items">{items.map(([n, price]) => <button type="button" key={n} onClick={() => bump(n, 1)}><b>{n}</b><span>{rs(price)}</span>{lines[n] > 0 && <i>{lines[n]}</i>}</button>)}</div>
      </div>
      <div className="sb-cart">
        <h4>{Noun}</h4>
        {!total && <p className="sb-note">Nothing added yet.</p>}
        <ul>{items.filter(([n]) => lines[n]).map(([n, price]) => <li key={n}><span>{n}</span><span className="sb-qty"><button type="button" aria-label={`One less ${n}`} onClick={() => bump(n, -1)}>-</button>{lines[n]}<button type="button" aria-label={`One more ${n}`} onClick={() => bump(n, 1)}>+</button></span><b>{rs(lines[n] * price)}</b></li>)}</ul>
        <p className="sb-total">{rs(total)}</p>
        {counter && (
          <>
            <div className="sb-seg" role="group" aria-label="Payment">{[['upi', region().india ? 'UPI' : 'Card'], ['cash', 'Cash'], ['credit', 'Credit']].map(([k, t]) => <button type="button" key={k} aria-pressed={mode === k} onClick={() => setMode(k)}>{t}</button>)}</div>
            {mode === 'upi' && total > 0 && <FakeCode />}
          </>
        )}
        <button type="button" className="sb-btn block" disabled={!total} onClick={() => { setDone(true); if (counter) act.billed(total, mode); }}>{counter ? (mode === 'credit' ? 'Save as credit' : 'Paid, save bill') : `Send ${noun} link`}</button>
      </div>
    </div>
  );
}

/* ---------- Trade tabs ---------- */
function Book({ cfg, act }) {
  const [taken, setTaken] = useState(() => Object.fromEntries(cfg.taken.map(([r, k], i) => [`${r}-${k}`, NAMES[(i + 5) % NAMES.length]])));
  const [warn, setWarn] = useState('');
  const [n, setN] = useState(0);
  const tap = (r, k) => {
    const key = `${r}-${k}`;
    if (taken[key]) { setWarn(`${cfg.cols[k]} at ${cfg.rows[r]} already has ${taken[key]}. Double booking stopped.`); return; }
    const who = NAMES[n % NAMES.length];
    setN(n + 1); setWarn('');
    setTaken({ ...taken, [key]: who });
    act.booked(`Confirm ${first(who)}, ${cfg.rows[r]}`, `${cfg.cols[k]}, just booked`, who);
  };
  return (
    <>
      <p className="sb-lead">Tap a free slot to book it. Try tapping a taken one.</p>
      <div className="sb-grid" style={{ '--cols': cfg.cols.length }}>
        <span />{cfg.cols.map((col) => <b key={col}>{col}</b>)}
        {cfg.rows.map((row, r) => [
          <b key={row}>{row}</b>,
          ...cfg.cols.map((col, k) => {
            const who = taken[`${r}-${k}`];
            return <button type="button" key={col} className={who ? 'taken' : ''} onClick={() => tap(r, k)} aria-label={who ? `${col} ${row}, booked by ${who}` : `Book ${col} at ${row}`}>{who ? first(who) : 'Free'}</button>;
          }),
        ])}
      </div>
      <p className="sb-warn" role="status">{warn}</p>
    </>
  );
}

function Register({ cfg, act, biz }) {
  const roll = NAMES.slice(0, 8);
  const [marks, setMarks] = useState({});
  const [saved, setSaved] = useState(false);
  const [lang, setLang] = useState('en');
  const cycle = (name) => { setSaved(false); setMarks({ ...marks, [name]: { present: 'absent', absent: 'late', late: 'present' }[marks[name] || 'present'] }); };
  const absent = roll.filter((name) => marks[name] === 'absent');
  const present = roll.filter((name) => (marks[name] || 'present') !== 'absent').length;
  return (
    <>
      <p className="sb-lead">{cfg.group}. Everyone starts present. Tap a name to change it.</p>
      <ul className="sb-roll">{roll.map((name, i) => <li key={name}><button type="button" className={`r-${marks[name] || 'present'}`} onClick={() => cycle(name)}><span>{i + 1}. {name}</span><i>{marks[name] || 'present'}</i></button></li>)}</ul>
      <button type="button" className="sb-btn" onClick={() => { setSaved(true); act.registered(absent.length); }}>Save attendance</button>
      {saved && (
        <div className="sb-after">
          <p><b>{present} of {roll.length} present.</b>{absent.length ? ' A message for each absent student’s parent:' : ' Nobody to follow up.'}</p>
          {absent.length > 0 && <div className="sb-seg" role="group" aria-label="Message language"><button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button><button type="button" aria-pressed={lang === 'hi'} onClick={() => setLang('hi')}>हिंदी</button></div>}
          {absent.map((name) => <p key={name} className="sb-bubble" lang={lang}>{MESSAGES.absent[lang]({ name: first(name), biz })}</p>)}
        </div>
      )}
    </>
  );
}

function Visits({ cfg, act }) {
  const [log, setLog] = useState({});
  const [at, setAt] = useState(null);
  const done = Object.keys(log).length;
  const check = (place, outcome) => {
    const value = /Order|Token/.test(outcome) ? 4200 : 0;
    setLog({ ...log, [place]: { outcome, time: `${9 + done}:${done % 2 ? '30' : '05'} am`, value } });
    setAt(null);
    act.visited(value);
  };
  return (
    <>
      <p className="sb-lead">Today’s plan. Check in where you are and say what happened.</p>
      <div className="sb-target"><span>Visits today</span><b>{done} of {cfg.places.length}</b><i style={{ width: `${(done / cfg.places.length) * 100}%` }} /></div>
      <ul className="sb-list">
        {cfg.places.map((place) => (
          <li key={place} className="sb-visit">
            <div><b>{place}</b><small>{log[place] ? `${log[place].outcome}, checked in ${log[place].time} with location` : 'Due today'}</small></div>
            {!log[place] && at !== place && <button type="button" className="sb-btn" onClick={() => setAt(place)}>Check in</button>}
            {at === place && <div className="sb-acts">{cfg.outcomes.map((o) => <button type="button" key={o} className="sb-btn ghost" onClick={() => check(place, o)}>{o}</button>)}</div>}
            {log[place] && <span className="sb-ok">Logged</span>}
          </li>
        ))}
      </ul>
      <p className="sb-note">The real app reads the phone’s location only when check in is pressed. It can be wrong or faked, so treat it as a record, not proof.</p>
    </>
  );
}

function Stock({ cfg, act }) {
  const [rows, setRows] = useState(() => cfg.items.map(([name, stock, reorder]) => ({ name, stock, reorder, ordered: false })));
  const [beep, setBeep] = useState('');
  const sell = (i) => setRows((all) => all.map((r, k) => (k === i ? { ...r, stock: Math.max(0, r.stock - 1) } : r)));
  const scan = () => {
    const i = Math.floor(Math.random() * rows.length);
    sell(i);
    setBeep(rows[i].name);
    setTimeout(() => setBeep(''), 900);
  };
  const low = rows.filter((r) => r.stock <= r.reorder && !r.ordered);
  const order = () => { setRows(rows.map((r) => (r.stock <= r.reorder ? { ...r, ordered: true } : r))); act.ordered(low.length, cfg.supplier); };
  return (
    <>
      <div className="sb-row">
        <p className="sb-lead">Sell a few and watch the reorder line.</p>
        <button type="button" className={`sb-btn scan${beep ? ' on' : ''}`} onClick={scan}>{beep ? `Scanned: ${beep}` : 'Scan a barcode'}</button>
      </div>
      <ul className="sb-list">
        {rows.map((r, i) => (
          <li key={r.name} className={`sb-stock${r.stock <= r.reorder ? ' low' : ''}`}>
            <div><b>{r.name}</b><small>{r.ordered ? 'On order' : r.stock <= r.reorder ? `Low. Reorder at ${r.reorder}` : `Reorder at ${r.reorder}`}</small></div>
            <strong>{r.stock}</strong>
            <button type="button" className="sb-btn ghost" onClick={() => sell(i)} disabled={!r.stock}>Sell 1</button>
          </li>
        ))}
      </ul>
      {low.length > 0 && <button type="button" className="sb-btn" onClick={order}>Draft purchase order to {cfg.supplier} for {low.length} item{low.length > 1 ? 's' : ''}</button>}
    </>
  );
}

/* ---------- Inbox ---------- */
const OPENERS = { money: 'Can you send the bill again?', sales: 'What would the price be for this?', booking: 'Is my time still fine?', date: 'Just checking about the date.', care: 'Thank you for remembering!', stock: 'Is it back in stock?', task: 'Any update?' };
const REPLIES = { money: (m) => `Paid ${rs(m.amount)} just now.`, sales: () => 'Sounds good. Please send the quotation.', booking: () => 'Confirmed, see you then.', date: () => 'Confirmed, thank you.', care: () => 'Thank you so much!', stock: () => 'Great, I will come by.', task: () => 'Thanks for the update.' };

function Inbox({ state, act, biz }) {
  const people = state.moves.filter((m) => m.message);
  const [open, setOpen] = useState(people[0]?.id);
  const [lang, setLang] = useState('en');
  const m = people.find((x) => x.id === open) || people[0];
  if (!m) return <p className="sb-lead">No conversations yet.</p>;
  const thread = state.threads[m.id] || [];
  const templates = [
    ...(m.kind === 'money' ? [['Payment reminder', m.message]] : [[m.kind === 'sales' ? 'Follow-up' : 'Reminder', m.message]]),
    ['Thank you', { en: `Thank you, ${first(m.to)}. Always happy to help. ${biz}`, hi: `धन्यवाद ${first(m.to)} जी। ${biz}` }],
  ];
  return (
    <div className="sb-inbox">
      <ul className="sb-convos">
        {people.map((x) => {
          const t = state.threads[x.id] || [];
          const last = t.at(-1);
          return (
            <li key={x.id}><button type="button" aria-current={x.id === m.id} onClick={() => setOpen(x.id)}>
              <span className="sb-avatar">{first(x.to)[0]}</span>
              <span><b>{x.to}</b><small>{last ? last.text : OPENERS[x.kind] || 'New message'}</small></span>
              {!t.length && <i>1</i>}
            </button></li>
          );
        })}
      </ul>
      <div className="sb-thread">
        <div className="sb-thread-head"><span className="sb-avatar">{first(m.to)[0]}</span><b>{m.to}</b><small>{m.why}</small></div>
        <div className="sb-thread-body">
          <p className="in">{OPENERS[m.kind] || 'Hello'}</p>
          {thread.map((x, i) => <p key={i} className={x.from === 'us' ? 'out' : 'in'} lang={x.lang}>{x.text}</p>)}
          {state.typing === m.id && <p className="in typing" aria-label="Typing"><i /><i /><i /></p>}
        </div>
        <div className="sb-thread-foot">
          <div className="sb-seg" role="group" aria-label="Message language"><button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button><button type="button" aria-pressed={lang === 'hi'} onClick={() => setLang('hi')}>हिं</button></div>
          {templates.map(([name, msg]) => <button type="button" key={name} className="sb-btn ghost" disabled={state.typing === m.id} onClick={() => act.say(m, msg[lang], lang, name === 'Thank you' ? null : REPLIES[m.kind]?.(m))}>{name}</button>)}
        </div>
      </div>
    </div>
  );
}

/* ---------- Customers ---------- */
function Customers({ state }) {
  const names = [...new Set([...state.moves.map((m) => m.to).filter(Boolean), ...state.leads.map((l) => first(l.name))])].slice(0, 8);
  const [pick, setPick] = useState(names[0]);
  const due = (n) => state.moves.filter((m) => m.to === n && m.kind === 'money' && !m.done).reduce((a, m) => a + m.amount, 0);
  const lead = (n) => state.leads.find((l) => first(l.name) === n);
  const events = state.log.filter((e) => e.who === pick);
  return (
    <div className="sb-people">
      <table>
        <thead><tr><th>Name</th><th>Balance</th><th>Last activity</th></tr></thead>
        <tbody>{names.map((n) => {
          const last = state.log.filter((e) => e.who === n).at(-1);
          return <tr key={n} aria-selected={n === pick} onClick={() => setPick(n)}><td><button type="button" onClick={() => setPick(n)}><span className="sb-avatar">{n[0]}</span>{n}</button></td><td className={due(n) ? 'due' : ''}>{due(n) ? rs(due(n)) : 'Clear'}</td><td>{last ? last.text : lead(n) ? 'Enquiry received' : 'Bought last week'}</td></tr>;
        })}</tbody>
      </table>
      <aside>
        <h4>{pick}</h4>
        <p className="sb-note">{due(pick) ? `${rs(due(pick))} outstanding` : 'Nothing outstanding'}{lead(pick) ? `. Open deal worth ${rs(lead(pick).value)}` : ''}</p>
        <ol className="sb-timeline">
          {[...events].reverse().map((e, i) => <li key={i}><b>{e.text}</b><small>{e.at}</small></li>)}
          <li><b>Customer created</b><small>Last month</small></li>
        </ol>
      </aside>
    </div>
  );
}

/* ---------- Reports ---------- */
const WEEK = [3200, 4100, 2800, 5200, 3900, 4600];
function Reports({ state, p }) {
  const open = state.moves.filter((m) => m.kind === 'money' && !m.done).reduce((a, m) => a + m.amount, 0);
  const done = state.moves.filter((m) => m.done).length;
  const series = [...WEEK, state.collected];
  const max = Math.max(...series, 1);
  const stages = p.stages.filter((x) => !/lost|cancel|churn|dropped/.test(x));
  const counts = stages.map((_, i) => state.leads.filter((l) => l.stage === i).length);
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  const hues = ['#0f8a5f', '#3e63dd', '#dc8a0c', '#7a5af8', '#d92d20', '#0e9384', '#667085'];
  let acc = 0;
  return (
    <div className="sb-reports">
      <div className="sb-kpis">
        <div><small>Collected today</small><b>{rs(state.collected)}</b></div>
        <div><small>Still owed to you</small><b className={open ? 'due' : ''}>{rs(open)}</b></div>
        <div><small>Won this month</small><b>{rs(state.won)}</b></div>
        <div><small>Done today</small><b>{done} of {state.moves.length}</b></div>
      </div>
      <div className="sb-charts">
        <figure>
          <figcaption>Collections, last 7 days</figcaption>
          <div className="sb-bars">{series.map((v, i) => <span key={i} className={i === 6 ? 'today' : ''} style={{ height: `${Math.max(3, (v / max) * 100)}%` }} title={rs(v)}><i>{['M', 'T', 'W', 'T', 'F', 'S', 'Today'][i]}</i></span>)}</div>
        </figure>
        <figure>
          <figcaption>{p.terms.leads[0]} by stage</figcaption>
          <div className="sb-donut-wrap">
            <svg viewBox="0 0 42 42" className="sb-donut" aria-hidden="true">
              <circle r="15.9" cx="21" cy="21" fill="none" stroke="#eef0f3" strokeWidth="6" />
              {counts.map((n, i) => { const len = (n / total) * 100; const el = <circle key={i} r="15.9" cx="21" cy="21" fill="none" stroke={hues[i % hues.length]} strokeWidth="6" strokeDasharray={`${len} ${100 - len}`} strokeDashoffset={25 - acc} />; acc += len; return el; })}
              <text x="21" y="23.5" textAnchor="middle" fontSize="7" fontWeight="600" fill="#101828">{state.leads.length}</text>
            </svg>
            <ul>{stages.map((x, i) => <li key={x}><i style={{ background: hues[i % hues.length] }} />{x.replace(/-/g, ' ')}<b>{counts[i]}</b></li>)}</ul>
          </div>
        </figure>
      </div>
      <h4 className="sb-sub">Activity</h4>
      <ul className="sb-feed">{[...state.log].reverse().slice(0, 6).map((e, i) => <li key={i}><span>{e.text}</span><small>{e.at}</small></li>)}{!state.log.length && <li className="sb-note">Use the other tabs and the activity appears here.</li>}</ul>
    </div>
  );
}

/* ---------- The whole thing ---------- */
function initial(slug) {
  const c = CAMPAIGNS[slug];
  const values = ITEMS[slug].map(([, price]) => price);
  return {
    moves: startMoves(c),
    leads: NAMES.slice(0, 5).map((name, i) => ({ id: `l${i}`, name, stage: i % 3, value: values[i % values.length] * (i + 1) })),
    collected: 0, won: 0, actions: 0, toast: '', next: 0, log: [], threads: {}, typing: null, clock: 0,
  };
}

function Machine({ slug }) {
  const p = INDUSTRIES[slug];
  const c = CAMPAIGNS[slug];
  const trade = TRADE[slug];
  const counter = COUNTER.includes(slug);
  const tabs = [['today', 'Today'], ['inbox', 'Inbox'], ['pipeline', p.terms.leads[0]], ['sell', counter ? 'Billing' : p.terms.quotes[0]], ...(trade ? [['trade', trade.label]] : []), ['people', p.terms.customers?.[0] || 'Customers'], ['reports', 'Reports']];
  const [tab, setTab] = useState('today');
  const [state, setState] = useState(() => initial(slug));
  const biz = useMemo(() => c.sign.replace(/\b\w+/g, (w) => w[0] + w.slice(1).toLowerCase()), [c]);

  // A demo clock: each action moves the morning on by a few minutes.
  const stamp = (n) => { const m = 8 * 60 + 4 + n * 3; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} am`; };
  const bump = (fn, toast = '', who) => setState((s) => {
    const next = fn(s);
    const log = toast ? [...next.log, { text: toast, who, at: stamp(s.clock) }] : next.log;
    return { ...next, log, clock: s.clock + 1, actions: s.actions + 1, toast };
  });
  const add = (s, move) => ({ ...s, moves: [{ id: `n${s.next}`, ...move }, ...s.moves], next: s.next + 1 });
  const act = {
    finish: (id, toast) => {
      const m = state.moves.find((x) => x.id === id);
      bump((s) => ({ ...s, moves: s.moves.map((x) => (x.id === id ? { ...x, done: true } : x)), collected: s.collected + (m.kind === 'money' ? m.amount : 0) }),
        toast || (m.kind === 'money' ? `${rs(m.amount)} received from ${m.to}` : `Done: ${m.title}`), m.to);
    },
    say: (m, text, lang, reply) => {
      bump((s) => ({ ...s, threads: { ...s.threads, [m.id]: [...(s.threads[m.id] || []), { from: 'us', text, lang }] }, typing: reply ? m.id : null }), `Message sent to ${m.to}`, m.to);
      if (!reply) return;
      setTimeout(() => setState((s) => {
        const paid = m.kind === 'money' && !s.moves.find((x) => x.id === m.id)?.done;
        const log = [...s.log, { text: paid ? `${rs(m.amount)} received from ${m.to}` : `${m.to} replied`, who: m.to, at: stamp(s.clock) }];
        return {
          ...s, typing: null, log, clock: s.clock + 1,
          threads: { ...s.threads, [m.id]: [...(s.threads[m.id] || []), { from: 'them', text: reply }] },
          moves: s.moves.map((x) => (x.id === m.id && ['money', 'booking', 'date', 'care'].includes(m.kind) ? { ...x, done: true } : x)),
          collected: s.collected + (paid ? m.amount : 0),
          toast: paid ? `${rs(m.amount)} received. The item is cleared from Today.` : `${m.to} replied`,
        };
      }), 1400);
    },
    later: (id) => setState((s) => ({ ...s, moves: [...s.moves.filter((x) => x.id !== id), s.moves.find((x) => x.id === id)] })),
    reset: () => setState(initial(slug)),
    newLead: () => bump((s) => ({ ...s, leads: [...s.leads.map((l) => ({ ...l, fresh: false })), { id: `x${s.next}`, name: NAMES[(s.next + 5) % NAMES.length], stage: 0, value: ITEMS[slug][s.next % 4][1], fresh: true }], next: s.next + 1 }), 'New enquiry from your web form'),
    advance: (id, wins) => bump((s) => {
      const lead = s.leads.find((l) => l.id === id);
      return { ...s, leads: s.leads.map((l) => (l.id === id ? { ...l, stage: l.stage + 1, fresh: false } : l)), won: s.won + (wins ? lead.value : 0) };
    }, ''),
    billed: (total, mode) => bump((s) => (mode === 'credit'
      ? add(s, { kind: 'money', title: `Collect ${rs(total)} from Ravi`, why: 'Credit bill, just now', amount: total, to: 'Ravi', message: { en: MESSAGES.due.en({ name: 'Ravi', biz, amount: rs(total), what: 'bill BL/0001' }), hi: MESSAGES.due.hi({ name: 'Ravi', biz, amount: rs(total), what: 'बिल BL/0001' }) } })
      : { ...s, collected: s.collected + total }), mode === 'credit' ? 'Added to your morning list' : 'Bill saved'),
    accepted: (total) => bump((s) => add(s, { kind: 'money', title: `Collect advance from ${first(c.to)}`, why: 'Quotation accepted, just now', amount: Math.round(total / 2), to: c.to, message: { en: MESSAGES.due.en({ name: first(c.to), biz, amount: rs(total / 2), what: 'the advance' }), hi: MESSAGES.due.hi({ name: first(c.to), biz, amount: rs(total / 2), what: 'एडवांस' }) } }), 'Accepted. Advance added to your morning list'),
    booked: (title, why, who) => bump((s) => add(s, { kind: 'booking', title, why, to: first(who), message: { en: MESSAGES.remind.en({ name: first(who), biz, what: why.split(',')[0] + ' today' }), hi: MESSAGES.remind.hi({ name: first(who), biz, what: 'आज की बुकिंग' }) } }), 'Booked. A confirmation is on your morning list'),
    registered: (absent) => bump((s) => s, absent ? 'Saved. Parents can be told in one tap' : 'Saved'),
    visited: (value) => bump((s) => ({ ...s, won: s.won + value }), value ? 'Order logged against the visit' : 'Visit logged'),
    ordered: (n, supplier) => bump((s) => s, `Draft order for ${n} item${n > 1 ? 's' : ''} sent to ${supplier}`),
  };
  const left = state.moves.filter((m) => !m.done).length;

  return (
    <div className="sb">
      <header className="sb-head">
        <div><b>{c.sign}</b><small>Sample data. Try anything; nothing is saved or sent.</small></div>
        <dl>
          <div><dt>To do</dt><dd>{left}</dd></div>
          <div><dt>Collected</dt><dd>{rs(state.collected)}</dd></div>
          <div><dt>Won</dt><dd>{rs(state.won)}</dd></div>
        </dl>
      </header>
      <div className="sb-tabs" role="tablist" aria-label={`${c.sign} demo`}>
        {tabs.map(([k, t]) => <button type="button" role="tab" key={k} id={`tab-${slug}-${k}`} aria-selected={tab === k} aria-controls={`panel-${slug}`} onClick={() => setTab(k)}>{t}{k === 'today' && left > 0 && <i>{left}</i>}</button>)}
      </div>
      <div className="sb-panel" role="tabpanel" id={`panel-${slug}`} aria-labelledby={`tab-${slug}-${tab}`}>
        {tab === 'today' && <Today state={state} act={act} biz={biz} />}
        {tab === 'inbox' && <Inbox state={state} act={act} biz={biz} />}
        {tab === 'people' && <Customers state={state} />}
        {tab === 'reports' && <Reports state={state} p={p} />}
        {tab === 'pipeline' && <Pipeline state={state} act={act} p={p} />}
        {tab === 'sell' && <Sell slug={slug} c={c} act={act} p={p} />}
        {tab === 'trade' && trade.type === 'book' && <Book cfg={trade} act={act} />}
        {tab === 'trade' && trade.type === 'register' && <Register cfg={trade} act={act} biz={biz} />}
        {tab === 'trade' && trade.type === 'visits' && <Visits cfg={trade} act={act} />}
        {tab === 'trade' && trade.type === 'stock' && <Stock cfg={trade} act={act} />}
      </div>
      <p className="sb-toast" role="status" aria-live="polite">{state.toast}</p>
      {state.actions >= 3 && (
        <div className="sb-hook">
          <p><b>That was the real app,</b> running a morning at an invented {p.name.toLowerCase().replace(/ &.*/, '')} business. Yours would start from your own customer list.</p>
          <Link to={`/signup?industry=${slug}`} className="btn">Start free with this edition</Link>
        </div>
      )}
    </div>
  );
}

export default function Sandbox({ slug, picker }) {
  const [picked, setPicked] = useState('retail');
  const current = slug || picked;
  return (
    <div className="sandbox">
      {picker && (
        <label className="sb-switch">
          <span>Business type</span>
          <select value={current} onChange={(e) => setPicked(e.target.value)}>
            {GROUPS.map((g) => <optgroup key={g.key} label={g.name}>{g.slugs.map((s) => <option key={s} value={s}>{tradeName(INDUSTRIES[s], region())}</option>)}</optgroup>)}
          </select>
        </label>
      )}
      <Machine key={current} slug={current} />
    </div>
  );
}

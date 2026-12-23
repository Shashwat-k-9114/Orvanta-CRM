// Inventory & suppliers, field sales, attendance and exams.
import { __t } from '../i18n/index.js';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MANAGERS } from '../../shared/schema.js';
import { api, useAdmin, useLoad, cash, day, today, label, download, toCsv, RESOURCES, can, showDate, showTime, region, phoneDigits } from './lib';
import { lower } from '../i18n/index.js';
import { Badge, Sheet, State, ContactActions } from './ui';
import { BarcodeImage } from './Barcode';
import { PayPicker, Printable, Receipt, useItems, useAction } from './Specialist';

const post = (path, body) => api(path, { method: 'POST', body });
const sum = (rows, fn) => rows.reduce((s, r) => s + (Number(fn(r)) || 0), 0);
const tracked = (p) => p.stock !== undefined && p.stock !== '';

/* ---------- inventory ---------- */

function Labels({ products, onClose }) {
  const [copies, setCopies] = useState(1);
  return (
    <Printable title="Barcode labels" onClose={onClose}>
      <p className="noprint">Copies of each: <input autoComplete="off" type="number" min="1" max="40" value={copies} onChange={(e) => setCopies(Math.min(40, Math.max(1, Number(e.target.value) || 1)))} /></p>
      <div className="labels">
        {products.flatMap((p) => Array.from({ length: copies }, (_, i) => (
          <div key={`${p.id}-${i}`}><b>{p.name}</b>{p.price ? <span>{cash(p.price)}</span> : null}<BarcodeImage value={p.barcode} /></div>
        )))}
      </div>
    </Printable>
  );
}

export function Inventory() {
  const { user, toast } = useAdmin();
  const products = useItems('products');
  const orders = useItems('purchaseorders');
  const vendors = useItems('vendors');
  const money = can(user.role, 'expenses', 'read');
  const bills = useLoad(money ? 'r/expenses' : null).data?.items || [];
  const [tab, setTab] = useState('stock');
  const [count, setCount] = useState({ productId: '', counted: '', note: '' });
  const [labels, setLabels] = useState(false);
  const [busy, run] = useAction();
  const reload = () => { products.reload(); orders.reload(); };
  const stocked = products.items.filter(tracked);
  const low = stocked.filter((p) => p.reorderLevel > 0 && p.stock <= p.reorderLevel);
  const vendorName = (id) => vendors.items.find((v) => v.id === id)?.name || 'No supplier';
  const owed = Object.entries(bills.reduce((m, e) => {
    const due = (e.amount || 0) - (e.paidAmount || 0);
    return e.vendorId && due > 0 ? { ...m, [e.vendorId]: (m[e.vendorId] || 0) + due } : m;
  }, {}));
  const open = orders.items.filter((o) => ['draft', 'ordered'].includes(o.status));
  const report = () => download(`stock-${today()}.csv`, toCsv(stocked.map((p) => ({ ...p, value: (p.stock || 0) * (p.cost || 0), supplier: vendorName(p.vendorId) })),
    ['name', 'barcode', 'stock', 'unit', 'cost', 'price', 'value', 'reorderLevel', 'supplier'].map((name) => ({ name, label: label(name) }))));
  return (
    <>
      <div className="page-head"><h1>Inventory</h1>
        <div className="head-actions">
          <Link className="b" to="/app/x/stock">Receive stock</Link>
          <Link className="b" to="/app/r/vendors">Suppliers</Link>
          <Link className="b primary" to="/app/r/purchaseorders/new">New purchase order</Link>
        </div>
      </div>
      <div className="stats">
        <div><small>Items tracked</small><b>{stocked.length}</b></div>
        <div><small>Stock value at cost</small><b>{cash(sum(stocked, (p) => p.stock * (p.cost || 0)))}</b></div>
        <div><small>Value at selling price</small><b>{cash(sum(stocked, (p) => p.stock * (p.price || 0)))}</b></div>
        <div><small>Need reordering</small><b>{low.length}</b></div>
      </div>
      <div className="seg">{['stock', 'orders', 'suppliers'].map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{__t(label(t))}</button>)}</div>
      <State loading={products.loading || orders.loading} error={products.error} onRetry={reload}>
        {tab === 'stock' && (
          <div className="cols">
            <section className="card">
              <h2>Running low <span className="count">{low.length}</span></h2>
              <ul className="mini">{low.map((p) => <li key={p.id}><Link to={`/app/r/products/${p.id}`}>{p.name}</Link><span>{p.stock} left · {vendorName(p.vendorId)}</span></li>)}{!low.length && <li className="muted">Nothing is running low. Set a reorder level on each item.</li>}</ul>
              {low.length > 0 && <button className="b primary" disabled={busy} onClick={() => run(async () => { const r = await post('x/reorder', {}); reload(); toast(r.orders ? `${r.orders} draft order(s) created` : 'Already on order, or no supplier set', !r.orders); if (r.withoutSupplier.length) toast(`Set a supplier for: ${r.withoutSupplier.join(', ')}`, true); })}>Draft purchase orders</button>}
              <div className="head-actions spaced">
                <button className="b" disabled={busy} onClick={() => run(async () => { const r = await post('x/barcodes', {}); products.reload(); toast(r.assigned ? `${r.assigned} barcodes created` : 'Every item already has one'); })}>Create missing barcodes</button>
                <button className="b" disabled={!stocked.some((p) => p.barcode)} onClick={() => setLabels(true)}>Print labels</button>
                <button className="b ghost" onClick={report}>Stock report (CSV)</button>
              </div>
            </section>
            <form className="card" onSubmit={(e) => { e.preventDefault(); run(async () => { await post('x/stock-count', count); setCount({ productId: '', counted: '', note: '' }); products.reload(); }, 'Stock corrected'); }}>
              <h2>Stock count correction</h2>
              <label>Item<select required value={count.productId} onChange={(e) => setCount({ ...count, productId: e.target.value })}><option value="">Choose…</option>{products.items.map((p) => <option key={p.id} value={p.id}>{p.name} (system: {p.stock || 0})</option>)}</select></label>
              <label>Counted quantity<input autoComplete="off" type="number" required min="0" step="any" value={count.counted} onChange={(e) => setCount({ ...count, counted: e.target.value })} /></label>
              <label>Reason<input autoComplete="off" required placeholder="Monthly count, damage…" value={count.note} onChange={(e) => setCount({ ...count, note: e.target.value })} /></label>
              <button className="b primary" disabled={busy}>Correct stock</button>
            </form>
          </div>
        )}
        {tab === 'orders' && (
          <section className="card">
            <h2>Open purchase orders</h2>
            <ul className="mini">{open.map((o) => (
              <li key={o.id}>
                <Link to={`/app/r/purchaseorders/${o.id}`}>{o.number} · {vendorName(o.vendorId)} <Badge v={o.status} /></Link>
                <span>{cash(sum(o.items || [], (i) => i.qty * i.cost))}
                  <button className="b" disabled={busy} onClick={() => run(async () => { await post('x/po-receive', { id: o.id }); reload(); }, 'Goods received; supplier bill recorded')}>Receive</button></span>
              </li>
            ))}{!open.length && <li className="muted">No open orders.</li>}</ul>
            <Link to="/app/r/purchaseorders">All purchase orders</Link>
          </section>
        )}
        {tab === 'suppliers' && (
          <section className="card">
            <h2>What you owe suppliers</h2>
            {!money ? <p className="muted">Your role cannot see money.</p> : (
              <ul className="mini">{owed.map(([id, due]) => {
                const v = vendors.items.find((x) => x.id === id);
                return <li key={id}><Link to={`/app/r/vendors/${id}`}>{v?.name}</Link><span><b>{cash(due)}</b> {v && <ContactActions compact contact={v} />}</span></li>;
              })}{!owed.length && <li className="muted">Nothing outstanding.</li>}</ul>
            )}
          </section>
        )}
      </State>
      {labels && <Labels products={stocked.filter((p) => p.barcode)} onClose={() => setLabels(false)} />}
    </>
  );
}

/* ---------- field sales ---------- */

const locate = () => new Promise((resolve) => {
  if (!navigator.geolocation) return resolve(null);
  navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }), () => resolve(null), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
});
const mapUrl = (v) => `https://www.google.com/maps?q=${v.lat},${v.lng}`;
const OUTCOMES = ['Order taken', 'Payment collected', 'Follow-up needed', 'Not interested', 'Shop closed'];

export function Field() {
  const { user, users, toast } = useAdmin();
  const customers = useItems('customers');
  const visits = useItems('checkins');
  const targets = useItems('targets');
  const [tab, setTab] = useState('today');
  const [area, setArea] = useState('');
  const [at, setAt] = useState('');
  const [form, setForm] = useState({});
  const [busy, run] = useAction();
  const manager = MANAGERS.includes(user.role);
  const done = new Set(visits.items.filter((v) => v.date === today() && v.userId === user.id).map((v) => v.customerId));
  const areas = [...new Set(customers.items.map((c) => c.area).filter(Boolean))].sort();
  const plan = customers.items
    .filter((c) => (area ? c.area === area : c.nextVisit && c.nextVisit <= today()) && !done.has(c.id))
    .sort((a, b) => (a.nextVisit || '9999').localeCompare(b.nextVisit || '9999'));
  const month = today().slice(0, 7);
  const nameOf = (id) => customers.items.find((c) => c.id === id)?.name || 'Unknown';
  const team = users.filter((u) => u.active && (manager || u.id === user.id)).map((u) => {
    const mine = visits.items.filter((v) => v.userId === u.id && v.date?.startsWith(month));
    const target = targets.items.find((t) => t.userId === u.id && t.month === month);
    return { ...u, visits: mine.length, today: mine.filter((v) => v.date === today()).length, value: sum(mine, (v) => v.orderValue), target };
  });

  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      // Location is read only at the moment of check-in, never in the background.
      const where = await locate();
      await post('x/checkin', { ...form, customerId: at, ...where });
      setAt(''); setForm({}); visits.reload(); customers.reload();
      toast(where ? 'Checked in with location' : 'Checked in. Location was not available.', !where);
    });
  };

  return (
    <>
      <div className="page-head"><h1>Field sales</h1><div className="head-actions"><Link className="b" to="/app/r/customers/new">New {lower(RESOURCES.customers.one)}</Link>{manager && <Link className="b primary" to={`/app/r/targets/new?month=${month}`}>Set target</Link>}</div></div>
      <div className="seg">{['today', 'visits', 'performance'].map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{__t(label(t))}</button>)}</div>
      <State loading={customers.loading || visits.loading} error={visits.error} onRetry={visits.reload}>
        {tab === 'today' && (
          <>
            <div className="toolbar">
              <select aria-label="Beat" value={area} onChange={(e) => setArea(e.target.value)}><option value="">Due today</option>{areas.map((a) => <option key={a} value={a}>Beat: {a}</option>)}</select>
              <select aria-label="Check in elsewhere" value="" onChange={(e) => setAt(e.target.value)}><option value="">Check in to anyone…</option>{customers.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              <span>{done.size} visited today</span>
            </div>
            {at && (
              <form className="card" onSubmit={submit}>
                <h2>Check in: {nameOf(at)}</h2>
                <label>What happened?<select required value={form.outcome || ''} onChange={(e) => setForm({ ...form, outcome: e.target.value })}><option value="">Choose…</option>{OUTCOMES.map((o) => <option key={o}>{o}</option>)}</select></label>
                <label>Order value<input autoComplete="off" type="number" min="0" value={form.orderValue || ''} onChange={(e) => setForm({ ...form, orderValue: e.target.value })} /></label>
                <label>Next visit<input type="date" min={today()} value={form.nextVisit || ''} onChange={(e) => setForm({ ...form, nextVisit: e.target.value })} /></label>
                <label>Note<textarea autoComplete="off" rows="2" value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
                <div className="save-bar"><button className="b primary" disabled={busy}>{busy ? 'Saving…' : 'Check in here'}</button><button type="button" className="b ghost" onClick={() => setAt('')}>Cancel</button></div>
              </form>
            )}
            <ul className="mini card">
              {plan.map((c) => (
                <li key={c.id}>
                  <span><Link to={`/app/r/customers/${c.id}`}>{c.name}</Link><br /><small>{[c.area, c.city, c.nextVisit && `due ${day(c.nextVisit)}`].filter(Boolean).join(' · ')}</small></span>
                  <span><ContactActions compact contact={c} links={{ customerId: c.id }} />
                    {(c.address || c.city) && <a className="b ghost" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent([c.name, c.address, c.city].filter(Boolean).join(', '))}`}>Directions</a>}
                    <button className="b primary" onClick={() => { setAt(c.id); setForm({}); window.scrollTo(0, 0); }}>Check in</button></span>
                </li>
              ))}
              {!plan.length && <li className="muted">No visits waiting. Choose a beat, or set “Next visit” on your {lower(RESOURCES.customers.label)}.</li>}
            </ul>
          </>
        )}
        {tab === 'visits' && (
          <ul className="mini card">
            {visits.items.filter((v) => manager || v.userId === user.id).slice(0, 100).map((v) => (
              <li key={v.id}>
                <span><b>{nameOf(v.customerId)}</b> · {v.outcome}<br /><small>{v.person} · {day(v.date)} {v.time}{v.note ? ` · ${v.note}` : ''}</small></span>
                <span>{v.orderValue > 0 && cash(v.orderValue)} {v.lat ? <a className="b ghost" target="_blank" rel="noopener noreferrer" href={mapUrl(v)}>Map ±{v.accuracy} m</a> : <small className="late">no location</small>}</span>
              </li>
            ))}
            {!visits.items.length && <li className="muted">No visits yet.</li>}
          </ul>
        )}
        {tab === 'performance' && (
          <>
            {team.map((u) => (
              <section key={u.id} className="card">
                <h2>{u.name}</h2>
                <p>{u.today} visits today · {u.visits} this month{u.target?.visits ? ` of ${u.target.visits}` : ''}</p>
                <p><b>{cash(u.value)}</b> ordered this month{u.target ? ` of ${cash(u.target.amount)} (${Math.round((u.value / (u.target.amount || 1)) * 100)}%)` : ' · no target set'}</p>
                {u.target && <progress max={u.target.amount || 1} value={u.value} />}
              </section>
            ))}
            <p className="muted">Phone location can be inaccurate or faked. Treat it as a record, not proof.</p>
          </>
        )}
      </State>
    </>
  );
}

/* ---------- attendance ---------- */

const classes = (people) => [...new Set(people.map((p) => p.batch).filter(Boolean))].sort();

export function Attendance() {
  const { org } = useAdmin();
  const people = useItems('customers');
  const entries = useItems('attendance');
  const [date, setDate] = useState(today());
  const [batch, setBatch] = useState('');
  const [marks, setMarks] = useState({});
  const [busy, run] = useAction();
  const roll = people.items.filter((p) => !batch || p.batch === batch).sort((a, b) => String(a.rollNo || a.name).localeCompare(String(b.rollNo || b.name), undefined, { numeric: true }));
  const saved = Object.fromEntries(entries.items.filter((e) => e.date === date).map((e) => [e.customerId, e.status]));
  const status = (id) => marks[id] || saved[id] || 'present';
  const absent = roll.filter((p) => saved[p.id] === 'absent');
  return (
    <>
      <div className="page-head"><h1>Attendance</h1><Link className="b ghost" to="/app/r/attendance">History</Link></div>
      <div className="toolbar">
        <input type="date" aria-label="Date" max={today()} value={date} onChange={(e) => { setDate(e.target.value); setMarks({}); }} />
        <select aria-label="Class" value={batch} onChange={(e) => { setBatch(e.target.value); setMarks({}); }}><option value="">All classes</option>{classes(people.items).map((c) => <option key={c} value={c}>{c}</option>)}</select>
        <span>{roll.filter((p) => status(p.id) === 'present').length} of {roll.length} present</span>
      </div>
      <State loading={people.loading || entries.loading} error={people.error} onRetry={people.reload}>
        <ul className="mini card">
          {roll.map((p) => (
            <li key={p.id}>
              <span>{p.rollNo ? `${p.rollNo}. ` : ''}{p.name} <small>{!batch && p.batch}</small></span>
              <span className="seg">{['present', 'absent', 'late', 'leave'].map((s) => <button key={s} className={status(p.id) === s ? 'on' : ''} onClick={() => setMarks({ ...marks, [p.id]: s })}>{label(s)}</button>)}</span>
            </li>
          ))}
          {!roll.length && <li className="muted">Add or <Link to="/app/x/import">import</Link> students first.</li>}
        </ul>
        <button className="b primary block" disabled={busy || !roll.length} onClick={() => run(async () => { await post('x/attendance', { date, marks: Object.fromEntries(roll.map((p) => [p.id, status(p.id)])) }); setMarks({}); entries.reload(); }, 'Attendance saved')}>Save attendance</button>
        {absent.length > 0 && (
          <section className="card">
            <h2>Absent <span className="count">{absent.length}</span></h2>
            <ul className="mini">{absent.map((p) => {
              const phone = p.guardianPhone || p.phone;
              const message = `${p.name} was marked absent on ${day(date)}. From ${org.name}`;
              return <li key={p.id}><span>{p.name}</span>{phone && <a className="b" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${phoneDigits(phone)}?text=${encodeURIComponent(message)}`}>Tell parent</a>}</li>;
            })}</ul>
          </section>
        )}
      </State>
    </>
  );
}

/* ---------- exams and report cards ---------- */

function ReportCards({ students, exams, marks, onClose }) {
  const { org } = useAdmin();
  return (
    <Printable title="Report cards" onClose={onClose}>
      {students.map((s) => (
        <section key={s.id} className="report-card">
          <header><h2>{org.company.legalName || org.name}</h2><p>{org.company.address}</p></header>
          <p><b>{s.name}</b>{s.rollNo ? ` · Roll ${s.rollNo}` : ''}{s.batch ? ` · ${s.batch}` : ''}</p>
          {exams.map((exam) => {
            const mine = marks.filter((m) => m.examId === exam.id && m.customerId === s.id);
            if (!mine.length) return null;
            const total = sum(mine, (m) => m.score);
            const max = (Number(exam.maxMarks) || 100) * mine.length;
            const pass = mine.every((m) => m.score >= (Number(exam.passMarks) || 0));
            return (
              <div key={exam.id}>
                <h3>{exam.name}</h3>
                <table><thead><tr><th>Subject</th><th>Marks</th><th>Out of</th></tr></thead>
                  <tbody>{mine.map((m) => <tr key={m.id}><td>{m.subject}</td><td>{m.score}</td><td>{exam.maxMarks || 100}</td></tr>)}</tbody></table>
                <p className="r"><b>{total} / {max} · {Math.round((total / max) * 1000) / 10}% · {pass ? 'Pass' : 'Needs improvement'}</b></p>
              </div>
            );
          })}
          <p className="sign">Class teacher · Principal</p>
        </section>
      ))}
    </Printable>
  );
}

export function Exams() {
  const people = useItems('customers');
  const exams = useItems('exams');
  const marks = useItems('marks');
  const [examId, setExam] = useState('');
  const [batch, setBatch] = useState('');
  const [subject, setSubject] = useState('');
  const [scores, setScores] = useState({});
  const [print, setPrint] = useState(false);
  const [busy, run] = useAction();
  const exam = exams.items.find((e) => e.id === examId);
  const group = batch || exam?.batch || '';
  const roll = people.items.filter((p) => !group || p.batch === group).sort((a, b) => String(a.rollNo || a.name).localeCompare(String(b.rollNo || b.name), undefined, { numeric: true }));
  const saved = Object.fromEntries(marks.items.filter((m) => m.examId === examId && m.subject === subject).map((m) => [m.customerId, m.score]));
  const choose = (setter) => (e) => { setter(e.target.value); setScores({}); };
  return (
    <>
      <div className="page-head"><h1>Marks & report cards</h1><div className="head-actions"><Link className="b" to="/app/r/exams/new">New exam</Link><button className="b" disabled={!marks.items.length} onClick={() => setPrint(true)}>Print report cards</button></div></div>
      <div className="toolbar">
        <select aria-label="Exam" value={examId} onChange={(e) => { choose(setExam)(e); setSubject(''); }}><option value="">Choose exam…</option>{exams.items.map((e) => <option key={e.id} value={e.id}>{e.name}{e.batch ? ` · ${e.batch}` : ''}</option>)}</select>
        <select aria-label="Class" value={batch} onChange={choose(setBatch)}><option value="">{exam?.batch || 'All classes'}</option>{classes(people.items).map((c) => <option key={c} value={c}>{c}</option>)}</select>
        {exam && <><input autoComplete="off" list="subjects" aria-label="Subject" placeholder="Subject" value={subject} onChange={choose(setSubject)} /><datalist id="subjects">{(exam.subjects || []).map((s) => <option key={s} value={s} />)}</datalist></>}
      </div>
      <State loading={people.loading || exams.loading || marks.loading} error={marks.error} onRetry={marks.reload}>
        {exam && subject ? (
          <form className="card" onSubmit={(e) => { e.preventDefault(); run(async () => { await post('x/marks', { examId, subject, scores }); setScores({}); marks.reload(); }, 'Marks saved'); }}>
            <h2>{subject} · out of {exam.maxMarks || 100}</h2>
            <ul className="mini">{roll.map((p) => <li key={p.id}><span>{p.rollNo ? `${p.rollNo}. ` : ''}{p.name}</span><input autoComplete="off" type="number" className="score" min="0" max={exam.maxMarks || 100} step="any" aria-label={`Marks for ${p.name}`} value={scores[p.id] ?? saved[p.id] ?? ''} onChange={(e) => setScores({ ...scores, [p.id]: e.target.value })} /></li>)}</ul>
            <button className="b primary" disabled={busy || !Object.keys(scores).length}>Save marks</button>
          </form>
        ) : <p className="empty">Choose an exam and a subject to enter marks.</p>}
      </State>
      {print && <ReportCards students={roll.filter((p) => marks.items.some((m) => m.customerId === p.id && (!examId || m.examId === examId)))} exams={examId ? [exam] : exams.items} marks={marks.items} onClose={() => setPrint(false)} />}
    </>
  );
}

/* ---------- class register: fees, attendance and marks, class by class ---------- */

const pct = (part, whole) => (whole ? Math.round((part / whole) * 1000) / 10 : null);

export function ClassRegister() {
  const people = useItems('customers');
  const attendance = useItems('attendance');
  const marks = useItems('marks');
  const exams = useItems('exams');
  const fees = useItems('fees');
  const [open, setOpen] = useState('');
  const [q, setQ] = useState('');
  const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const maxOf = Object.fromEntries(exams.items.map((e) => [e.id, Number(e.maxMarks) || 100]));

  // One row per student: dues, last-30-day attendance and average marks.
  const stats = (p) => {
    const days = attendance.items.filter((a) => a.customerId === p.id && a.date >= since);
    const here = days.filter((a) => a.status === 'present' || a.status === 'late').length;
    const scored = marks.items.filter((m) => m.customerId === p.id && m.score !== '' && m.score !== undefined);
    const got = sum(scored, (m) => m.score);
    const outOf = sum(scored, (m) => maxOf[m.examId] || 100);
    const due = sum(fees.items.filter((f) => f.customerId === p.id && f.status === 'due'), (f) => f.amount);
    return { attendance: pct(here, days.length), marks: pct(got, outOf), due };
  };
  const rows = people.items.map((p) => ({ p, ...stats(p) }));
  const groups = [...new Set(rows.map((r) => r.p.batch || 'No class set'))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const avg = (list, k) => { const v = list.map((r) => r[k]).filter((x) => x !== null); return v.length ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10) / 10 : null; };
  const shown = rows.filter((r) => (r.p.batch || 'No class set') === open && (!q || JSON.stringify(r.p).toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => String(a.p.rollNo || a.p.name).localeCompare(String(b.p.rollNo || b.p.name), undefined, { numeric: true }));
  const loading = people.loading || attendance.loading || marks.loading || fees.loading;
  const exportClass = () => download(`${open}-${today()}.csv`, toCsv(shown.map((r) => ({ rollNo: r.p.rollNo || '', name: r.p.name, guardian: r.p.guardian || '', phone: r.p.guardianPhone || r.p.phone || '', feesDue: r.due, attendancePct: r.attendance ?? '', marksPct: r.marks ?? '' })),
    ['rollNo', 'name', 'guardian', 'phone', 'feesDue', 'attendancePct', 'marksPct'].map((name) => ({ name, label: label(name) }))));

  return (
    <>
      <div className="page-head">
        <h1>{open || 'Class register'}</h1>
        <div className="head-actions">
          {open && <button className="b ghost" onClick={exportClass}>Export class</button>}
          {open ? <button className="b ghost" onClick={() => { setOpen(''); setQ(''); }}>All classes</button> : <Link className="b primary" to="/app/r/customers/new">Add student</Link>}
        </div>
      </div>
      <p className="muted">Attendance is the last 30 days. Marks are the average across all exams entered. Set each student's class on their record.</p>
      <State loading={loading && !people.items.length} error={people.error} onRetry={people.reload}>
        {!open ? (
          <div className="class-grid">
            {groups.map((g) => {
              const list = rows.filter((r) => (r.p.batch || 'No class set') === g);
              const due = sum(list, (r) => r.due);
              return (
                <button key={g} className="card class-card" onClick={() => setOpen(g)}>
                  <h2>{__t(g)}</h2>
                  <dl>
                    <div><dt>Students</dt><dd>{list.length}</dd></div>
                    <div><dt>Fees due</dt><dd className={due > 0 ? 'late' : ''}>{cash(due)}</dd></div>
                    <div><dt>Attendance</dt><dd>{avg(list, 'attendance') ?? '–'}{avg(list, 'attendance') !== null && '%'}</dd></div>
                    <div><dt>Marks</dt><dd>{avg(list, 'marks') ?? '–'}{avg(list, 'marks') !== null && '%'}</dd></div>
                  </dl>
                </button>
              );
            })}
            {!groups.length && <p className="empty">Add or <Link to="/app/x/import">import</Link> students, with a class for each, to see them here.</p>}
          </div>
        ) : (
          <>
            <div className="toolbar"><input autoComplete="off" type="search" placeholder="Search this class…" aria-label="Search this class" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <ul className="rows">
              <li className="row head" aria-hidden="true"><span>Student</span><span>Fees due</span><span>Attendance</span><span>Marks</span><span /></li>
              {shown.map((r) => (
                <li key={r.p.id} className="row">
                  <span data-label="Student"><Link to={`/app/r/customers/${r.p.id}`}>{r.p.rollNo ? `${r.p.rollNo}. ` : ''}{r.p.name}</Link>{r.p.guardian ? <small className="muted"> · {r.p.guardian}</small> : null}</span>
                  <span data-label="Fees due" className={r.due > 0 ? 'late' : ''}>{r.due > 0 ? cash(r.due) : 'Clear'}</span>
                  <span data-label="Attendance" className={r.attendance !== null && r.attendance < 75 ? 'late' : ''}>{r.attendance === null ? '–' : `${r.attendance}%`}</span>
                  <span data-label="Marks">{r.marks === null ? '–' : `${r.marks}%`}</span>
                  <span className="row-end"><ContactActions compact contact={{ ...r.p, phone: r.p.guardianPhone || r.p.phone }} links={{ customerId: r.p.id }} /></span>
                </li>
              ))}
            </ul>
            <p className="muted">Quick links: <Link to="/app/x/attendance">Mark attendance</Link> · <Link to="/app/x/exams">Enter marks</Link> · <Link to="/app/x/fees">Raise or collect fees</Link></p>
          </>
        )}
      </State>
    </>
  );
}

/* ---------- patient queue ---------- */

const nowTime = () => new Date().toTimeString().slice(0, 5);
const later = (t, mins) => { const [h, m] = t.split(':').map(Number); const x = Math.min(23 * 60 + 59, h * 60 + m + mins); return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
const waited = (r) => (r.arrivedAt ? Math.max(0, Math.round((Date.now() - Date.parse(r.arrivedAt)) / 60000)) : null);

/** Today's patients in token order: walk-ins and booked patients together, with who is waiting and for how long. */
export function Queue() {
  const { toast } = useAdmin();
  const appts = useItems('appointments');
  const patients = useItems('customers');
  const [doctor, setDoctor] = useState('');
  const [walk, setWalk] = useState({ name: '', phone: '', fee: '' });
  const [paying, setPaying] = useState(null);
  const [mode, setMode] = useState('cash');
  const [busy, run] = useAction();
  const day0 = today();
  const todays = appts.items.filter((a) => a.date === day0 && !['cancelled'].includes(a.status));
  const doctors = [...new Set(appts.items.map((a) => a.doctor).filter(Boolean))].sort();
  const mine = todays.filter((a) => !doctor || a.doctor === doctor);
  const nameOf = (a) => patients.items.find((p) => p.id === a.customerId)?.name || 'Patient';
  const nextToken = Math.max(0, ...todays.map((a) => Number(a.token) || 0)) + 1;
  const [receipt, setReceipt] = useState(null);
  // The doctor's last fee is offered next time, so the desk rarely types it.
  const feeOf = (d) => appts.items.find((a) => a.doctor === d && Number(a.fee) > 0)?.fee || '';
  const save = (id, patch) => api(`r/appointments/${id}`, { method: 'PUT', body: patch });
  const arrive = (a) => run(async () => { await save(a.id, { status: 'arrived', token: a.token || nextToken, arrivedAt: new Date().toISOString() }); appts.reload(); }, `Token ${a.token || nextToken}`);
  const callIn = (a) => run(async () => { await save(a.id, { status: 'in-consult' }); appts.reload(); }, `${nameOf(a)} called in`);
  const finish = (a) => run(async () => { await save(a.id, { status: 'done' }); appts.reload(); });
  const addWalkIn = (e) => {
    e.preventDefault();
    const who = doctor || walk.doctor?.trim();
    if (!who) { toast('Type the doctor’s name first', true); return; }
    run(async () => {
      const phone = walk.phone.trim();
      const digits = phone.replace(/\D/g, '').slice(-9);
      let p = digits.length >= 6 && patients.items.find((x) => String(x.phone || '').replace(/\D/g, '').endsWith(digits));
      if (!p) p = await api('r/customers', { method: 'POST', body: { name: walk.name.trim(), phone } });
      const start = nowTime();
      await api('r/appointments', { method: 'POST', body: { customerId: p.id, doctor: who, date: day0, ...(walk.fee && { fee: walk.fee }), start, end: later(start, 10), status: 'arrived', token: nextToken, arrivedAt: new Date().toISOString(), walkIn: true, reason: 'Walk-in' } });
      setWalk({ name: '', phone: '', fee: walk.fee, doctor: walk.doctor });
      appts.reload(); patients.reload();
    }, `Token ${nextToken} given`);
  };
  const groups = [
    ['With the doctor', mine.filter((a) => a.status === 'in-consult')],
    ['Waiting', mine.filter((a) => a.status === 'arrived').sort((x, y) => (x.token || 0) - (y.token || 0))],
    ['Booked, not arrived', mine.filter((a) => a.status === 'booked').sort((x, y) => String(x.start).localeCompare(String(y.start)))],
    ['Seen today', mine.filter((a) => a.status === 'done')],
  ];
  return (
    <>
      <div className="page-head"><h1>Patient queue</h1><div className="head-actions">
        <select aria-label="Doctor" value={doctor} onChange={(e) => setDoctor(e.target.value)}><option value="">All doctors</option>{doctors.map((d) => <option key={d}>{d}</option>)}</select>
        <Link className="b" to="/app/x/schedule">Day view</Link>
      </div></div>
      <form className="card inline-form" onSubmit={addWalkIn}>
        <h2>Walk-in</h2>
        <label>Name<input autoComplete="off" required value={walk.name} onChange={(e) => setWalk({ ...walk, name: e.target.value })} /></label>
        <label>Phone<input autoComplete="off" inputMode="tel" value={walk.phone} onChange={(e) => setWalk({ ...walk, phone: e.target.value })} /></label>
        {!doctor && <label>Doctor<input required list="queue-doctors" autoComplete="off" value={walk.doctor || ''} onChange={(e) => setWalk({ ...walk, doctor: e.target.value })} /><datalist id="queue-doctors">{doctors.map((d) => <option key={d} value={d} />)}</datalist></label>}
        <label>Consultation fee<input autoComplete="off" type="number" min="0" step="any" value={walk.fee} onChange={(e) => setWalk({ ...walk, fee: e.target.value })} /></label>
        <button className="b primary" disabled={busy}>Give token {nextToken}</button>
      </form>
      <State loading={appts.loading} error={appts.error} onRetry={appts.reload}>
        {groups.map(([title, rows]) => (
          <section className="card" key={title}>
            <h2>{__t(title)} <span className="muted">{rows.length}</span></h2>
            {rows.length ? (
              <ul className="rows">{rows.map((a) => (
                <li key={a.id} className="row queue-row">
                  <b className="token">{a.token ? `#${a.token}` : a.start}</b>
                  <span><Link to={`/app/r/appointments/${a.id}`}>{nameOf(a)}</Link><br /><small className="muted">{[a.doctor, a.reason, waited(a) !== null && a.status === 'arrived' ? `waiting ${waited(a)} min` : ''].filter(Boolean).join(' · ')}</small></span>
                  <span className="row-actions">
                    {a.billId ? <Badge v="paid" /> : <button className="b ghost" disabled={busy} onClick={() => { setMode('cash'); setPaying({ id: a.id, name: nameOf(a), fee: a.fee || feeOf(a.doctor) }); }}>{a.fee ? `Collect ${cash(a.fee)}` : 'Take fee'}</button>}
                    {a.status === 'booked' && <button className="b" disabled={busy} onClick={() => arrive(a)}>Arrived</button>}
                    {a.status === 'arrived' && <button className="b primary" disabled={busy} onClick={() => callIn(a)}>Call in</button>}
                    {a.status === 'in-consult' && <><Link className="b primary" to={`/app/r/visits/new?${new URLSearchParams({ customerId: a.customerId, doctor: a.doctor || '', date: day0 })}`}>Write visit note</Link><button className="b" disabled={busy} onClick={() => finish(a)}>Done</button></>}
                  </span>
                </li>
              ))}</ul>
            ) : <p className="muted">None.</p>}
          </section>
        ))}
      </State>
      {paying && (
        <Sheet title="Consultation fee" onClose={() => setPaying(null)}>
          <form onSubmit={(e) => { e.preventDefault(); run(async () => { const sale = await api('x/visit-fee', { method: 'POST', body: { id: paying.id, fee: paying.fee, mode } }); setPaying(null); appts.reload(); setReceipt(sale); }, 'Fee received'); }}>
            <p>{paying.name}</p>
            <label>Amount<input autoComplete="off" type="number" required min="0.01" step="any" autoFocus value={paying.fee || ''} onChange={(e) => setPaying({ ...paying, fee: e.target.value })} /></label>
            <PayPicker total={Number(paying.fee) || 0} mode={mode} setMode={setMode} credit={false} />
            <button className="b primary block" disabled={busy}>Money received</button>
          </form>
        </Sheet>
      )}
      {receipt && <Receipt sale={receipt} onClose={() => setReceipt(null)} />}
    </>
  );
}

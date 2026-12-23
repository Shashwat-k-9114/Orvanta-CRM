// Specialist screens: counter, tables & kitchen, schedule, stock, production, fees, day report, import.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams } from 'react-router-dom';
import { INDUSTRIES } from '../../shared/industries.js';
import { appsFor } from '../../shared/specialist.js';
import { round2, roundMoney, discountAmount } from '../../shared/money.js';
import { chargesTax, currencySymbol } from '../../shared/region.js';
import { api, useAdmin, useLoad, cash, day, today, label, recordTitle, download, downloadBlob, RESOURCES, showDate, showTime, region, phoneDigits } from './lib';
import { lower } from '../i18n/index.js';
import { xlsxBlob, readXlsx } from './xlsx';
import { I, Sheet, State, Badge } from './ui';
import PayQr from '../PayQr';
import { BRAND } from '../../shared/brand.js';
import { CameraScanner, useHardwareScanner, findByCode } from './Barcode';
import { Inventory, Field, Attendance, Exams, ClassRegister, Queue } from './Operations';

const modes = () => (region().india ? ['cash', 'upi', 'card', 'bank-transfer', 'credit'] : ['cash', 'card', 'bank-transfer', 'mobile-money', 'credit']);
/** Whether this business charges tax, by its country's rules. */
const taxOn = (org) => chargesTax(org.company, region());
export const useItems = (type) => {
  const { data, loading, error, reload } = useLoad(RESOURCES[type] ? `r/${type}` : null);
  return { items: data?.items || [], loading: loading && !data, error, reload };
};
const post = (path, body) => api(path, { method: 'POST', body });

/** Runs an action once, showing errors, and refusing double clicks. */
export function useAction() {
  const { toast } = useAdmin();
  const [busy, setBusy] = useState(false);
  const run = async (fn, done) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); if (done) toast(done); } catch (e) { toast(e.message, true); } finally { setBusy(false); }
  };
  return [busy, run];
}

/* ---------- printing ---------- */

export function Printable({ title, onClose, narrow, children }) {
  return createPortal(
    <div className="print-layer">
      <div className="print-actions"><button className="b primary" onClick={() => window.print()}>Print</button><button className="b" onClick={onClose}>Done</button></div>
      <article className={`print-sheet${narrow ? ' narrow' : ''}`} aria-label={title}>{children}</article>
    </div>,
    document.body,
  );
}

const Letterhead = () => {
  const { org } = useAdmin();
  const c = org.company;
  return (
    <header>
      <h2>{c.legalName || org.name}</h2>
      <p>{[c.address, c.phone, c.email, c.gstin && `${region().taxId} ${c.gstin}`, c.pan && `PAN ${c.pan}`].filter(Boolean).join(' · ')}</p>
    </header>
  );
};

/** The GST inside a bill, rate by rate. Bill prices include tax. */
function GstSummary({ sale }) {
  const gross = sale.lines.reduce((s, l) => s + l.qty * l.price, 0);
  const factor = gross ? (gross - (Number(sale.discount) || 0)) / gross : 0;
  const byRate = new Map();
  for (const l of sale.lines) {
    const rate = Number(l.gstRate) || 0;
    const value = l.qty * l.price * factor;
    byRate.set(rate, (byRate.get(rate) || 0) + value);
  }
  const rows = [...byRate].sort((a, b) => a[0] - b[0]).map(([rate, value]) => {
    const taxable = roundMoney((value * 100) / (100 + rate));
    const tax = roundMoney(value - taxable);
    return { rate, taxable, tax, cgst: round2(tax / 2), sgst: round2(tax - round2(tax / 2)) };
  });
  if (!region().india) {
    return (
      <table className="gst-summary">
        <thead><tr><th>{region().tax}</th><th>Net</th><th>Tax</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.rate}><td>{r.rate}%</td><td>{cash(r.taxable)}</td><td>{cash(r.tax)}</td></tr>)}</tbody>
      </table>
    );
  }
  return (
    <table className="gst-summary">
      <thead><tr><th>GST</th><th>Taxable</th><th>CGST</th><th>SGST</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.rate}><td>{r.rate}%</td><td>{cash(r.taxable)}</td><td>{cash(r.cgst)}</td><td>{cash(r.sgst)}</td></tr>)}</tbody>
      <tfoot><tr><td>Total</td><td>{cash(rows.reduce((s, r) => s + r.taxable, 0))}</td><td colSpan="2">GST {cash(rows.reduce((s, r) => s + r.cgst + r.sgst, 0))}</td></tr></tfoot>
    </table>
  );
}

export function Receipt({ sale, onClose }) {
  const { org } = useAdmin();
  return (
    <Printable title="Receipt" narrow onClose={onClose}>
      <Letterhead />
      <p><b>{taxOn(org) ? 'Tax invoice' : 'Bill / receipt'}</b> {sale.number}<br />{day(sale.date)} · {sale.customerName}</p>
      <table>
        <thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
        <tbody>{sale.lines.map((l, i) => <tr key={i}><td>{l.desc}</td><td>{l.qty}</td><td>{cash(l.price)}</td><td>{cash(l.qty * l.price)}</td></tr>)}</tbody>
      </table>
      {sale.discount > 0 && <p className="r">Discount{sale.discountPct ? ` (${sale.discountPct}%)` : ''} −{cash(sale.discount)}</p>}
      <p className="r total">Total {cash(sale.total)}</p>
      {taxOn(org) && <GstSummary sale={sale} />}
      <p>{sale.status === 'due' ? 'Payment due' : `Paid by ${sale.mode === 'upi' ? 'UPI' : lower(label(sale.mode))}`}</p>
      {sale.status === 'due' && <PayQr upiId={org.company.upiId} payLink={org.company.payLink} name={org.name} amount={sale.total} note={sale.number} />}
      <p>Thank you.</p>
      <p className="muted">Made with {BRAND.name}</p>
    </Printable>
  );
}

const vitalsOf = (v) => [v.bp && `BP ${v.bp}`, v.pulse && `Pulse ${v.pulse}`, v.temp && `Temp ${v.temp}°F`, v.spo2 && `SpO₂ ${v.spo2}%`, v.weight && `Wt ${v.weight} kg`, v.height && `Ht ${v.height} cm`, v.sugar && `Sugar ${v.sugar} mg/dL`].filter(Boolean).join(' · ');

export function Prescription({ visit, onClose }) {
  const patient = useLoad(`r/customers/${visit.customerId}`).data;
  return (
    <Printable title="Prescription" onClose={onClose}>
      <Letterhead />
      <p><b>{patient?.name}</b>{patient?.gender ? ` · ${label(patient.gender)}` : ''}{patient?.dob ? ` · born ${day(patient.dob)}` : ''}<br />{day(visit.date)}{visit.doctor ? ` · ${visit.doctor}` : ''}</p>
      {patient?.allergies && <p><b>Allergies:</b> {patient.allergies}</p>}
      {vitalsOf(visit) && <p><b>Vitals:</b> {vitalsOf(visit)}</p>}
      {[['Complaint', visit.complaint], ['Diagnosis', visit.diagnosis]].filter(([, v]) => v).map(([k, v]) => <section key={k}><h3>{__t(k)}</h3><p className="pre">{v}</p></section>)}
      {visit.medicines?.length > 0 && (
        <section>
          <h3>℞</h3>
          <table><thead><tr><th>Medicine</th><th>Dose</th><th>When</th><th>Days</th><th>Instructions</th></tr></thead>
            <tbody>{visit.medicines.map((m, i) => <tr key={i}><td>{m.medicine}</td><td>{m.dose}</td><td>{m.frequency}</td><td>{m.days}</td><td>{m.instructions}</td></tr>)}</tbody></table>
        </section>
      )}
      {visit.prescription && <section><h3>{visit.medicines?.length ? 'Notes' : 'Prescription'}</h3><p className="pre">{visit.prescription}</p></section>}
      {visit.tests?.length > 0 && <p><b>Tests advised:</b> {visit.tests.join(', ')}</p>}
      {visit.advice && <section><h3>Advice</h3><p className="pre">{visit.advice}</p></section>}
      {visit.followUp && <p>Follow-up on {day(visit.followUp)}</p>}
      <p className="sign">Signature</p>
    </Printable>
  );
}

function RefName({ to, id }) {
  const { data } = useLoad(id && RESOURCES[to] ? `r/${to}/${id}` : null);
  return data ? recordTitle(to, data) : '';
}

const shown = (f, v) => {
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return null;
  if (f.type === 'money') return cash(v);
  if (f.type === 'date') return day(v);
  if (f.type === 'boolean') return v ? 'Yes' : 'No';
  if (f.type === 'select') return ({ upi: 'UPI', ota: 'OTA', tbb: 'To be billed', ep: 'EP' })[v] || label(v);
  if (f.type === 'lines') return v.join(', ');
  return String(v);
};

/**
 * Any record printed as a document on the letterhead: a lab report, job card, gate pass, receipt.
 * The module says which fields to show (doc.show), which item tables (all of them by default), and a closing line.
 */
export function RecordDoc({ type, record, onClose }) {
  const def = RESOURCES[type];
  const doc = def.doc || {};
  const person = def.fields.find((f) => f.type === 'ref' && f.to === 'customers');
  const pick = doc.show ? doc.show.map((n) => def.fields.find((f) => f.name === n)).filter(Boolean) : def.fields.filter((f) => f.type !== 'items' && f.name !== 'number' && f !== person);
  const tables = def.fields.filter((f) => f.type === 'items' && (!doc.items || doc.items.includes(f.name)) && record[f.name]?.length);
  return (
    <Printable title={doc.title || def.one} onClose={onClose}>
      <Letterhead />
      <p><b>{doc.title || def.one}</b>{record.number ? ` ${record.number}` : ''}{person && record[person.name] ? <> · <RefName to="customers" id={record[person.name]} /></> : null}</p>
      <table className="doc-fields"><tbody>
        {pick.map((f) => {
          const v = f.type === 'ref' ? (record[f.name] ? <RefName to={f.to} id={record[f.name]} /> : null) : shown(f, record[f.name]);
          return v ? <tr key={f.name}><th>{f.label}</th><td className={f.type === 'textarea' ? 'pre' : undefined}>{v}</td></tr> : null;
        })}
      </tbody></table>
      {tables.map((t) => (
        <section key={t.name}>
          <h3>{t.label}</h3>
          <table className="doc-table">
            <thead><tr>{t.columns.filter((c) => !c.internal).map((c) => <th key={c.key} className={c.type === 'number' ? 'r' : undefined}>{c.label}</th>)}</tr></thead>
            <tbody>{record[t.name].map((row, i) => <tr key={i}>{t.columns.filter((c) => !c.internal).map((c) => <td key={c.key} className={c.type === 'number' ? 'r' : undefined}>{c.type === 'checkbox' ? (row[c.key] ? '✓' : '') : c.type === 'product' ? <RefName to="products" id={row[c.key]} /> : String(row[c.key] ?? '')}</td>)}</tr>)}</tbody>
          </table>
        </section>
      ))}
      {doc.footer && <p className="pre">{doc.footer}</p>}
      {doc.sign !== false && <p className="sign">{doc.sign || 'Signature'}</p>}
      <p className="muted">Made with {BRAND.name}</p>
    </Printable>
  );
}

/** Choose how it was paid, with a scan-to-pay code for UPI. */
export function PayPicker({ total, mode, setMode, credit = true }) {
  const { org } = useAdmin();
  return (
    <>
      <div className="seg pay">{modes().filter((m) => credit || m !== 'credit').map((m) => <button type="button" key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{m === 'upi' ? 'UPI' : label(m)}</button>)}</div>
      {mode === 'upi' && (org.company.upiId
        ? <><PayQr upiId={org.company.upiId} name={org.name} amount={total} /><p className="muted">Confirm the money has arrived before saving.</p></>
        : <p className="muted">Add your UPI ID in <Link to="/app/settings">Settings</Link> to show a scan-to-pay code.</p>)}
      {!region().india && ['card', 'bank-transfer'].includes(mode) && org.company.payLink && <><PayQr payLink={org.company.payLink} /><p className="muted">Confirm the money has arrived before saving.</p></>}
    </>
  );
}

/* ---------- shared cart ---------- */

function ProductPicker({ products, onPick, placeholder = 'Scan a barcode or type a name…' }) {
  const { toast } = useAdmin();
  const [q, setQ] = useState('');
  const [camera, setCamera] = useState(false);
  const scanned = (code) => {
    const hit = findByCode(products, code);
    if (hit) { onPick(hit); toast(`Added ${hit.name}`); } else toast(`No item has barcode ${code}. Add it under Products.`, true);
  };
  useHardwareScanner(scanned);
  const term = q.trim().toLowerCase();
  const matches = (term ? products.filter((p) => [p.name, p.sku, p.barcode, p.category].some((v) => String(v || '').toLowerCase().includes(term))) : products).slice(0, 24);
  const enter = (e) => {
    e.preventDefault();
    // A barcode scanner types the code and presses Enter.
    const exact = findByCode(products, term);
    if (!exact && /^\d{6,}$/.test(term)) { scanned(term); setQ(''); return; }
    const pick = exact || (term && matches[0]);
    if (pick) { onPick(pick); setQ(''); }
  };
  return (
    <>
      <form onSubmit={enter} className="scan-row"><input autoComplete="off" className="big-input" type="search" autoFocus aria-label="Find item" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} /><button type="button" className="b" onClick={() => setCamera(true)}>Camera</button></form>
      {camera && <CameraScanner onCode={scanned} onClose={() => setCamera(false)} />}
      <div className="product-grid">
        {matches.map((p) => (
          <button type="button" key={p.id} onClick={() => { onPick(p); setQ(''); }}>
            <b>{p.name}</b><span>{cash(p.price || 0)}</span>{p.stock !== undefined && p.stock !== '' && <small>{p.stock} left</small>}
          </button>
        ))}
        {!matches.length && <p className="muted">No matching item. <Link to="/app/r/products/new">Add one</Link></p>}
      </div>
    </>
  );
}

/** Items that keep stock cannot be added past what is in stock; services (stock left blank) have no limit. */
const stockOf = (p) => (p.stock !== undefined && p.stock !== '' && p.stock !== null ? Number(p.stock) : null);

function useCart() {
  const { toast } = useAdmin();
  const [lines, setLines] = useState([]);
  const add = (p) => {
    const max = stockOf(p);
    const have = lines.find((x) => x.productId === p.id);
    const next = (have ? Number(have.qty) || 0 : 0) + 1;
    if (max !== null && next > max) { toast(max > 0 ? `Only ${max} of ${p.name} in stock` : `${p.name} is out of stock`, true); return; }
    setLines((l) => {
      const at = l.findIndex((x) => x.productId === p.id);
      return at >= 0 ? l.map((x, i) => (i === at ? { ...x, qty: Number(x.qty) + 1 } : x)) : [...l, { productId: p.id, desc: p.name, qty: 1, price: p.price || 0, ...(max !== null && { max }) }];
    });
  };
  const set = (i, k, v) => {
    const line = lines[i];
    if (k === 'qty' && line?.max !== undefined && Number(v) > line.max) { toast(`Only ${line.max} of ${line.desc} in stock`, true); v = line.max; }
    setLines((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  };
  const drop = (i) => setLines((l) => l.filter((_, j) => j !== i));
  const total = lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.price) || 0), 0);
  return { lines: lines.map(({ max, ...l }) => l), raw: lines, add, set, drop, total, clear: () => setLines([]) };
}

function CartLines({ cart, notes }) {
  return (
    <ul className="cart">
      {cart.raw.map((l, i) => (
        <li key={l.productId || i}>
          <b>{l.desc}{l.max !== undefined && <small className="muted"> {l.max} in stock</small>}</b>
          <input autoComplete="off" type="number" min="0" max={l.max} step="any" aria-label={`Quantity of ${l.desc}`} value={l.qty} onChange={(e) => cart.set(i, 'qty', e.target.value)} />
          <input autoComplete="off" type="number" min="0" step="any" aria-label={`Rate of ${l.desc}`} value={l.price} onChange={(e) => cart.set(i, 'price', e.target.value)} />
          <button type="button" className="icon-btn" aria-label={`Remove ${l.desc}`} onClick={() => cart.drop(i)}><I n="x" /></button>
          {notes && <input autoComplete="off" className="note" placeholder="Kitchen note" value={l.note || ''} onChange={(e) => cart.set(i, 'note', e.target.value)} />}
        </li>
      ))}
      {!cart.lines.length && <li className="muted">Nothing added yet.</li>}
    </ul>
  );
}

/* ---------- billing counter ---------- */

/** Discount as rupees or a percentage, with the rupee value shown for a percentage. */
export function DiscountInput({ value, type, onValue, onType, gross }) {
  const off = discountAmount(gross, value, type);
  return (
    <div className="discount">
      <label>Discount<input autoComplete="off" type="number" min="0" max={type === 'percent' ? 100 : undefined} step="any" value={value} onChange={(e) => onValue(e.target.value)} /></label>
      <div className="seg" role="group" aria-label="Discount in">
        <button type="button" className={type === 'amount' ? 'on' : ''} aria-pressed={type === 'amount'} onClick={() => onType('amount')}>{currencySymbol(region())}</button>
        <button type="button" className={type === 'percent' ? 'on' : ''} aria-pressed={type === 'percent'} onClick={() => onType('percent')}>%</button>
      </div>
      {type === 'percent' && Number(value) > 0 && <small className="muted">= {cash(off)} off</small>}
    </div>
  );
}

function Counter() {
  const { org } = useAdmin();
  const products = useItems('products');
  const customers = useItems('customers');
  const cart = useCart();
  const [mode, setMode] = useState('cash');
  const [customerId, setCustomerId] = useState('');
  const [discount, setDiscount] = useState('');
  const [discountType, setDiscountType] = useState('amount');
  const [sale, setSale] = useState(null);
  const [busy, run] = useAction();
  const total = Math.max(0, roundMoney(cart.total - discountAmount(cart.total, discount, discountType)));
  const save = () => run(async () => {
    setSale(await post('x/sale', { items: cart.lines, mode, customerId, discount, discountType }));
    cart.clear(); setDiscount(''); setCustomerId(''); setMode('cash'); products.reload();
  }, 'Bill saved');
  return (
    <>
      <div className="page-head"><h1>Billing counter</h1><Link className="b ghost" to="/app/r/sales">Past bills</Link></div>
      <State loading={products.loading} error={products.error} onRetry={products.reload}>
        <div className="pos">
          <section className="card"><ProductPicker products={products.items} onPick={cart.add} /></section>
          <section className="card">
            <h2>Bill</h2>
            <CartLines cart={cart} />
            <label>Customer<select value={customerId} onChange={(e) => setCustomerId(e.target.value)}><option value="">Walk-in</option>{customers.items.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}</select></label>
            <DiscountInput value={discount} type={discountType} onValue={setDiscount} onType={setDiscountType} gross={cart.total} />
            <p className="grand">{cash(total)}</p>
            {!taxOn(org) && (region().india
              ? <p className="muted small">Bills show GST once you add your GSTIN in <Link to="/app/settings">Settings</Link>. Until then the bill is a plain receipt with no GST.</p>
              : <p className="muted small">Bills show {region().tax} once you add your tax details in <Link to="/app/settings">Settings</Link>.</p>)}
            <PayPicker total={total} mode={mode} setMode={setMode} />
            <button className="b primary block" disabled={busy || !cart.lines.length} onClick={save}>{busy ? 'Saving…' : mode === 'credit' ? 'Save as credit' : 'Paid, save bill'}</button>
          </section>
        </div>
      </State>
      {sale && <Receipt sale={sale} onClose={() => setSale(null)} />}
    </>
  );
}

/* ---------- tables and kitchen ---------- */

function useLive(reload, seconds = 8) {
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) reload(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [reload, seconds]);
}

const NEXT = { new: ['preparing', 'Start'], preparing: ['ready', 'Ready'], ready: ['served', 'Served'] };

function TableSheet({ table, tab, products, onClose, onChanged, onBill }) {
  const cart = useCart();
  const [mode, setMode] = useState('cash');
  const [busy, run] = useAction();
  const lines = (tab?.lines || []).filter((l) => l.state !== 'cancelled');
  const total = lines.reduce((s, l) => s + l.qty * l.price, 0);
  return (
    <Sheet title={`Table ${table}`} onClose={onClose}>
      {lines.length > 0 && (
        <ul className="mini">{lines.map((l) => (
          <li key={l.id}><span>{l.qty} × {l.name}</span><span><Badge v={l.state} /> {cash(l.qty * l.price)}
            {l.state !== 'served' && <button className="icon-btn" aria-label={`Cancel ${l.name}`} onClick={() => run(async () => { await post('x/tab-line', { id: tab.id, lineId: l.id, state: 'cancelled' }); onChanged(); })}><I n="x" /></button>}</span></li>
        ))}</ul>
      )}
      <h3>Add items</h3>
      <ProductPicker products={products} onPick={cart.add} placeholder="Type a dish…" />
      {cart.lines.length > 0 && <><CartLines cart={cart} notes /><button className="b primary block" disabled={busy} onClick={() => run(async () => { await post('x/tab-add', { table, items: cart.lines }); cart.clear(); onChanged(); }, 'Sent to kitchen')}>Send to kitchen</button></>}
      {lines.length > 0 && !cart.lines.length && (
        <>
          <p className="grand">{cash(total)}</p>
          <PayPicker total={total} mode={mode} setMode={setMode} credit={false} />
          <button className="b primary block" disabled={busy} onClick={() => run(async () => onBill(await post('x/tab-bill', { id: tab.id, mode })), 'Table billed')}>Bill table</button>
        </>
      )}
    </Sheet>
  );
}

function Kitchen() {
  const tabs = useItems('tabs');
  const tables = useItems('tables');
  const products = useItems('products');
  const [view, setView] = useState('tables');
  const [table, setTable] = useState('');
  const [sale, setSale] = useState(null);
  const [, run] = useAction();
  const reload = tabs.reload;
  useLive(reload);
  const open = tabs.items.filter((t) => t.status === 'open');
  const names = [...new Set([...tables.items.map((t) => t.name).reverse(), ...open.map((t) => t.table)])];
  const queue = open.flatMap((t) => t.lines.filter((l) => NEXT[l.state]).map((l) => ({ ...l, tab: t }))).sort((a, b) => a.at.localeCompare(b.at));
  return (
    <>
      <div className="page-head"><h1>Tables & kitchen</h1>
        <div className="head-actions">
          <div className="seg">{['tables', 'kitchen'].map((v) => <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{label(v)}</button>)}</div>
          <Link className="b ghost" to="/app/r/tables">Manage tables</Link>
        </div>
      </div>
      <State loading={tabs.loading || tables.loading} error={tabs.error} onRetry={reload}>
        {view === 'tables' ? (
          <div className="floor">
            {names.map((name) => {
              const t = open.find((x) => x.table === name);
              const ready = t?.lines.some((l) => l.state === 'ready');
              return <button key={name} className={t ? (ready ? 'ready' : 'busy') : ''} onClick={() => setTable(name)}><b>{name}</b><span>{t ? cash(t.lines.filter((l) => l.state !== 'cancelled').reduce((s, l) => s + l.qty * l.price, 0)) : 'Free'}</span>{ready && <small>Food ready</small>}</button>;
            })}
            <button onClick={() => setTable('Takeaway')}><b>+ Takeaway</b></button>
            {!names.length && <p className="muted">Add your tables first with “Manage tables”.</p>}
          </div>
        ) : (
          <div className="kds">
            {queue.map((l) => (
              <article key={l.id} className={l.state}>
                <header><b>{l.tab.table}</b><small>{Math.max(0, Math.round((Date.now() - new Date(l.at)) / 60000))} min</small></header>
                <p><b>{l.qty} ×</b> {l.name}</p>
                {l.note && <p className="late">{l.note}</p>}
                <button className="b primary block" onClick={() => run(async () => { await post('x/tab-line', { id: l.tab.id, lineId: l.id, state: NEXT[l.state][0] }); reload(); })}>{NEXT[l.state][1]}</button>
              </article>
            ))}
            {!queue.length && <p className="muted">No pending orders.</p>}
          </div>
        )}
      </State>
      {table && <TableSheet key={table} table={table} tab={open.find((t) => t.table === table)} products={products.items} onClose={() => setTable('')} onChanged={reload} onBill={(s) => { setTable(''); setSale(s); reload(); products.reload(); }} />}
      {sale && <Receipt sale={sale} onClose={() => setSale(null)} />}
    </>
  );
}

/* ---------- schedule: a day by doctor/stylist/table, or a two-week room calendar ---------- */

const shift = (date, n) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

function Schedule() {
  const keys = Object.keys(RESOURCES).filter((k) => RESOURCES[k].clash && !RESOURCES[k].clash.weekly);
  const [type, setType] = useState(keys[0]);
  const [date, setDate] = useState(today());
  const def = RESOURCES[type];
  const records = useItems(type);
  const customers = useItems('customers');
  const rooms = useItems('rooms');
  if (!def) return <p className="empty">Nothing to schedule in this edition.</p>;
  const rule = def.clash;
  const live = records.items.filter((r) => !['cancelled', 'no-show'].includes(r.status));
  const name = (r) => customers.items.find((c) => c.id === r.customerId)?.name || r[def.title] || def.one;
  const newLink = (by, extra) => `/app/r/${type}/new?${new URLSearchParams({ [rule.by]: by, ...extra })}`;
  const range = Boolean(rule.endDate);
  const span = range ? 14 : 1;
  const dates = Array.from({ length: span }, (_, i) => shift(date, i));
  const resources = [...new Set([...(type === 'stays' ? rooms.items.map((r) => r.name) : []), ...live.map((r) => String(r[rule.by]).trim())])].filter(Boolean).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return (
    <>
      <div className="page-head"><h1>{range ? 'Room calendar' : 'Day view'}</h1><Link className="b primary" to={`/app/r/${type}/new?${rule.date}=${date}`}><I n="plus" /> New {lower(def.one)}</Link></div>
      <div className="toolbar">
        {keys.length > 1 && <select aria-label="Schedule" value={type} onChange={(e) => setType(e.target.value)}>{keys.map((k) => <option key={k} value={k}>{RESOURCES[k].label}</option>)}</select>}
        <button className="b" onClick={() => setDate(shift(date, -(range ? 7 : 1)))} aria-label="Earlier">‹</button>
        <input type="date" aria-label="Date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button className="b" onClick={() => setDate(shift(date, range ? 7 : 1))} aria-label="Later">›</button>
        <button className="b ghost" onClick={() => setDate(today())}>Today</button>
      </div>
      <State loading={records.loading} error={records.error} onRetry={records.reload}>
        {range ? (
          <div className="card tape">
            <table>
              <thead><tr><th>Room</th>{dates.map((d) => <th key={d} className={d === today() ? 'now' : ''}>{showDate(d, { day: 'numeric', month: 'short' })}</th>)}</tr></thead>
              <tbody>
                {resources.map((room) => (
                  <tr key={room}>
                    <th>{room}</th>
                    {dates.map((d) => {
                      const r = live.find((x) => String(x[rule.by]).trim() === room && x[rule.date] <= d && d < x[rule.endDate]);
                      const roomId = rooms.items.find((x) => x.name === room)?.id;
                      return <td key={d}>{r ? <Link className={`slot s-${r.status}`} to={`/app/r/${type}/${r.id}`} title={name(r)}>{name(r)}</Link> : <Link className="free" aria-label={`Book ${room} on ${d}`} to={newLink(room, { checkIn: d, checkOut: shift(d, 1), ...(roomId && { roomId }) })}>+</Link>}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {!resources.length && <p className="muted">Add your <Link to="/app/r/rooms">rooms</Link> first.</p>}
          </div>
        ) : (
          <div className="dayview">
            {resources.map((who) => {
              const booked = live.filter((r) => String(r[rule.by]).trim() === who && r[rule.date] === date).sort((a, b) => a[rule.start].localeCompare(b[rule.start]));
              return (
                <section key={who} className="card">
                  <h2>{who} <span className="count">{booked.length}</span></h2>
                  <ul className="mini">{booked.map((r) => <li key={r.id}><Link to={`/app/r/${type}/${r.id}`}>{r[rule.start]}–{r[rule.end]} · {name(r)}</Link><Badge v={r.status} /></li>)}{!booked.length && <li className="muted">Free all day</li>}</ul>
                  <Link className="b ghost" to={newLink(who, { [rule.date]: date })}><I n="plus" /> Book</Link>
                </section>
              );
            })}
            {!resources.length && <p className="muted">Create the first booking and each {rule.by} gets a column here.</p>}
          </div>
        )}
      </State>
    </>
  );
}

/* ---------- goods received ---------- */

function Stock() {
  const products = useItems('products');
  const vendors = useItems('vendors');
  const received = useItems('purchases');
  const blank = { productId: '', qty: '', cost: '', batchNo: '', expiry: '' };
  const [rows, setRows] = useState([blank]);
  const [vendorId, setVendor] = useState('');
  const [busy, run] = useAction();
  const set = (i, k) => (e) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: e.target.value } : r)));
  const withBatches = Boolean(RESOURCES.batches);
  const { toast } = useAdmin();
  const [camera, setCamera] = useState(false);
  const scanned = (code) => {
    const hit = findByCode(products.items, code);
    if (!hit) { toast(`No item has barcode ${code}`, true); return; }
    setRows((all) => {
      const at = all.findIndex((r) => r.productId === hit.id);
      if (at >= 0) return all.map((r, i) => (i === at ? { ...r, qty: (Number(r.qty) || 0) + 1 } : r));
      return [...all.filter((r) => r.productId), { ...blank, productId: hit.id, qty: 1, cost: hit.cost || '' }];
    });
  };
  useHardwareScanner(scanned);
  const submit = (e) => {
    e.preventDefault();
    run(async () => { await post('x/receive', { vendorId, items: rows }); setRows([blank]); products.reload(); received.reload(); }, 'Stock added');
  };
  return (
    <>
      <div className="page-head"><h1>Receive stock</h1><button type="button" className="b" onClick={() => setCamera(true)}>Scan with camera</button></div>
      {camera && <CameraScanner onCode={scanned} onClose={() => setCamera(false)} />}
      <form className="card" onSubmit={submit}>
        <label>Supplier<select value={vendorId} onChange={(e) => setVendor(e.target.value)}><option value="">None</option>{vendors.items.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
        {rows.map((r, i) => (
          <div className="item-row" key={i}>
            <label className="col-item">Item<select required value={r.productId} onChange={set(i, 'productId')}><option value="">Choose…</option>{products.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label>Qty<input autoComplete="off" type="number" required min="0.001" step="any" value={r.qty} onChange={set(i, 'qty')} /></label>
            <label>Unit cost<input autoComplete="off" type="number" min="0" step="any" value={r.cost} onChange={set(i, 'cost')} /></label>
            {withBatches && <><label>Batch<input autoComplete="off" value={r.batchNo} onChange={set(i, 'batchNo')} /></label><label>Expiry<input type="date" value={r.expiry} onChange={set(i, 'expiry')} /></label></>}
            {rows.length > 1 && <button type="button" className="icon-btn" aria-label="Remove row" onClick={() => setRows(rows.filter((_, j) => j !== i))}><I n="x" /></button>}
          </div>
        ))}
        <div className="save-bar"><button type="button" className="b" onClick={() => setRows([...rows, blank])}><I n="plus" /> Add row</button><button className="b primary" disabled={busy}>Add to stock</button></div>
        {!products.items.length && <p className="muted">First <Link to="/app/r/products/new">create your items</Link> or import them.</p>}
      </form>
      <section className="card"><h2>Recently received</h2>
        <ul className="mini">{received.items.slice(0, 15).map((p) => <li key={p.id}><Link to={`/app/r/purchases/${p.id}`}>{p.number} · {p.lines.map((l) => `${l.qty} ${l.desc}`).join(', ')}</Link><span>{day(p.date)}</span></li>)}{!received.items.length && <li className="muted">Nothing yet.</li>}</ul>
      </section>
    </>
  );
}

/* ---------- production ---------- */

function Production() {
  const orders = useItems('workorders');
  const boms = useItems('boms');
  const products = useItems('products');
  const [entry, setEntry] = useState({});
  const [busy, run] = useAction();
  const byId = useMemo(() => Object.fromEntries(products.items.map((p) => [p.id, p])), [products.items]);
  const open = orders.items.filter((o) => o.status !== 'done');
  return (
    <>
      <div className="page-head"><h1>Production</h1><div className="head-actions"><Link className="b" to="/app/r/boms">Bills of materials</Link><Link className="b primary" to="/app/r/workorders/new"><I n="plus" /> Work order</Link></div></div>
      <State loading={orders.loading || boms.loading || products.loading} error={orders.error} onRetry={orders.reload}>
        {open.map((o) => {
          const bom = boms.items.find((b) => b.productId === o.productId);
          const left = Math.max(0, o.quantity - (o.produced || 0));
          const value = entry[o.id] || {};
          const set = (k) => (e) => setEntry({ ...entry, [o.id]: { ...value, [k]: e.target.value } });
          return (
            <section key={o.id} className="card">
              <h2><Link to={`/app/r/workorders/${o.id}`}>{o.title}</Link> <Badge v={o.status} /></h2>
              <p>{byId[o.productId]?.name || 'No finished item set'} · {o.produced || 0} of {o.quantity} made{o.due ? ` · due ${day(o.due)}` : ''}</p>
              <progress max={o.quantity} value={o.produced || 0} />
              {bom ? (
                <ul className="mini">{(bom.components || []).map((c) => {
                  const need = Number(c.qty) * left;
                  const have = Number(byId[c.productId]?.stock) || 0;
                  return <li key={c.productId}><span>{byId[c.productId]?.name}</span><span className={have < need ? 'late' : ''}>need {Math.round(need * 100) / 100}, have {have}{have < need ? ', short' : ''}</span></li>;
                })}</ul>
              ) : <p className="muted">No bill of materials for this item.</p>}
              {bom && (
                <form className="share" onSubmit={(e) => { e.preventDefault(); run(async () => { await post('x/produce', { id: o.id, ...value }); setEntry({ ...entry, [o.id]: {} }); orders.reload(); products.reload(); }, 'Output recorded and materials used'); }}>
                  <input autoComplete="off" type="number" min="0" step="any" required placeholder="Good qty" aria-label="Good quantity" value={value.qty || ''} onChange={set('qty')} />
                  <input autoComplete="off" type="number" min="0" step="any" placeholder="Rejected" aria-label="Rejected quantity" value={value.rejected || ''} onChange={set('rejected')} />
                  <button className="b primary" disabled={busy}>Record output</button>
                </form>
              )}
            </section>
          );
        })}
        {!open.length && <p className="empty">No open work orders.</p>}
      </State>
    </>
  );
}

/* ---------- fees ---------- */

function Fees() {
  const { org } = useAdmin();
  const fees = useItems('fees');
  const people = useItems('customers');
  const [form, setForm] = useState({ title: '', amount: '', due: today(), batch: '' });
  const [paying, setPaying] = useState(null);
  const [mode, setMode] = useState('cash');
  const [sale, setSale] = useState(null);
  const [busy, run] = useAction();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const batches = [...new Set(people.items.map((p) => p.batch).filter(Boolean))];
  const due = fees.items.filter((f) => f.status === 'due').sort((a, b) => a.due.localeCompare(b.due));
  const who = (f) => people.items.find((p) => p.id === f.customerId);
  const plural = lower(RESOURCES.customers.label);
  return (
    <>
      <div className="page-head"><h1>Collect fees</h1><Link className="b ghost" to="/app/r/fees">All fees</Link></div>
      <div className="cols">
        <section className="card">
          <h2>To collect <span className="count">{due.length}</span></h2>
          <ul className="mini">
            {due.map((f) => {
              const p = who(f);
              const message = `Hi ${p?.name || ''}, a reminder from ${org.name}: ${f.title} of ${cash(f.amount)} is due on ${day(f.due)}.`;
              const phone = String(p?.guardianPhone || p?.phone || '').replace(/\D/g, '');
              return (
                <li key={f.id}>
                  <span>{p?.name} · {f.title}<br /><small className={f.due < today() ? 'late' : ''}>due {day(f.due)}</small></span>
                  <span><b>{cash(f.amount)}</b> {phone && <a className="b ghost" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${phoneDigits(phone)}?text=${encodeURIComponent(message)}`}>Remind</a>} <button className="b primary" onClick={() => { setPaying(f); setMode('cash'); }}>Collect</button></span>
                </li>
              );
            })}
            {!due.length && <li className="muted">Nothing outstanding.</li>}
          </ul>
        </section>
        <form className="card" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await post('x/fees-generate', form); fees.reload(); if (!r.created) throw new Error('Everyone already has this fee, or there is no one to charge'); }, 'Fees raised'); }}>
          <h2>Raise a fee for everyone</h2>
          <label>Fee name<input autoComplete="off" required placeholder="January tuition" value={form.title} onChange={set('title')} /></label>
          <label>Amount<input autoComplete="off" type="number" required min="1" value={form.amount} onChange={set('amount')} /></label>
          <label>Due date<input type="date" required value={form.due} onChange={set('due')} /></label>
          {batches.length > 0 && <label>Only this batch<select value={form.batch} onChange={set('batch')}><option value="">All {plural}</option>{batches.map((b) => <option key={b} value={b}>{b}</option>)}</select></label>}
          <button className="b primary" disabled={busy}>Raise for {form.batch || `all ${plural}`}</button>
        </form>
      </div>
      {paying && (
        <Sheet title={`Collect ${cash(paying.amount)}`} onClose={() => setPaying(null)}>
          <p>{who(paying)?.name} · {paying.title}</p>
          <PayPicker total={paying.amount} mode={mode} setMode={setMode} credit={false} />
          <button className="b primary block" disabled={busy} onClick={() => run(async () => { setSale(await post('x/fee-collect', { id: paying.id, mode })); setPaying(null); fees.reload(); }, 'Collected')}>Money received</button>
        </Sheet>
      )}
      {sale && <Receipt sale={sale} onClose={() => setSale(null)} />}
    </>
  );
}

/* ---------- day report ---------- */

export function DayReport() {
  const sales = useItems('sales');
  const payments = useItems('payments');
  const [date, setDate] = useState(today());
  const [printing, setPrinting] = useState(false);
  const bills = sales.items.filter((s) => s.date === date && s.status !== 'cancelled');
  const received = payments.items.filter((p) => p.date === date);
  const group = (rows, key, value) => Object.entries(rows.reduce((m, r) => ({ ...m, [key(r)]: (m[key(r)] || 0) + value(r) }), {})).sort((a, b) => b[1] - a[1]);
  const sum = (rows, fn) => rows.reduce((s, r) => s + (Number(fn(r)) || 0), 0);
  const signed = (p) => (p.direction === 'refund' ? -1 : 1) * p.amount;
  const body = (
    <>
      <div className="stats">
        <div><small>Bills</small><b>{bills.length}</b></div>
        <div><small>Billed</small><b>{cash(sum(bills, (b) => b.total))}</b></div>
        <div><small>Money received</small><b>{cash(sum(received, signed))}</b></div>
        <div><small>On credit</small><b>{cash(sum(bills.filter((b) => b.status === 'due'), (b) => b.total))}</b></div>
        <div><small>{region().tax} in bills</small><b>{cash(sum(bills, (b) => b.taxAmount))}</b></div>
      </div>
      <section className="card"><h2>Received by method</h2><ul className="mini">{group(received, (p) => p.mode, signed).map(([k, v]) => <li key={k}><span>{label(k)}</span><b>{cash(v)}</b></li>)}</ul></section>
      <section className="card"><h2>What sold</h2><ul className="mini">{group(bills.flatMap((b) => b.lines), (l) => l.desc, (l) => l.qty * l.price).slice(0, 25).map(([k, v]) => <li key={k}><span>{k}</span><b>{cash(v)}</b></li>)}</ul></section>
    </>
  );
  return (
    <>
      <div className="page-head"><h1>Day report</h1><div className="head-actions"><input type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} /><button className="b" onClick={() => setPrinting(true)}>Print</button></div></div>
      <State loading={sales.loading || payments.loading} error={sales.error || payments.error} onRetry={sales.reload}>{body}</State>
      {printing && <Printable title="Day report" onClose={() => setPrinting(false)}><Letterhead /><h3>Day report, {day(date)}</h3>{body}</Printable>}
    </>
  );
}

/* ---------- import from a spreadsheet, and backup ---------- */

export function parseCsv(text) {
  const rows = [[]];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; } else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); } else cell += c;
  }
  rows.at(-1).push(cell.replace(/\r$/, ''));
  return rows.filter((r) => r.some((x) => x.trim()));
}

const IMPORT_SKIP = ['items', 'ref', 'user', 'lines'];
const cellText = (v) => (v === undefined || v === null ? '' : typeof v === 'string' ? v.trim() : v);

/** What each column of the template takes, for the "How to fill" sheet. */
const howTo = (f) => (f.type === 'select' ? `Pick from the drop-down (${f.options.length} choices)`
  : f.type === 'date' ? (region().country === 'US' ? 'A date, like 12/31/2026' : 'A date, like 31-12-2026')
    : f.type === 'boolean' ? 'yes or no'
      : f.type === 'phone' ? 'Digits, with + and the country code for numbers abroad'
        : f.type === 'digits' ? `${f.length || ''} digits`.trim()
          : f.type === 'gstin' ? '15 characters, like 27ABCPE1234F1ZB'
            : f.type === 'pan' ? '10 characters, like ABCPE1234F'
              : ['number', 'money'].includes(f.type) ? 'A number' : 'Text');

export function Import() {
  const { user, toast } = useAdmin();
  const types = ['customers', 'products', 'leads', 'vendors'].filter((t) => RESOURCES[t]);
  const [type, setType] = useState('customers');
  const [rows, setRows] = useState([]);
  const [result, setResult] = useState(null);
  const [busy, run] = useAction();
  const fields = RESOURCES[type].fields.filter((f) => !f.readOnly && !IMPORT_SKIP.includes(f.type));
  const read = useCallback(async (file) => {
    let table;
    try { table = /\.xlsx$/i.test(file.name) ? await readXlsx(file) : parseCsv(await file.text()); } catch (e) { toast(e.message, true); return; }
    const [head = [], ...body] = table;
    const key = (v) => String(v).trim().toLowerCase().replace(/\s*\*$/, '');
    const map = head.map((h) => fields.find((f) => [f.name, f.label, f.english].some((v) => v?.toLowerCase() === key(h)))?.name);
    if (!map.some(Boolean)) { toast('No column headings matched. Start from the template.', true); return; }
    setResult(null);
    setRows(body.map((r) => Object.fromEntries(map.map((name, i) => [name, cellText(r[i])]).filter(([name, v]) => name && v !== ''))).filter((r) => Object.keys(r).length));
  }, [fields, toast]);
  const send = () => run(async () => {
    const total = { imported: 0, errors: [] };
    for (let i = 0; i < rows.length; i += 200) {
      const r = await post(`import/${type}`, { rows: rows.slice(i, i + 200) });
      total.imported += r.imported;
      total.errors.push(...r.errors.map((e) => (rows.length > 200 ? `Block ${i / 200 + 1}, ${e}` : e)));
    }
    setResult(total); setRows([]);
  });
  const template = () => {
    const blob = xlsxBlob([
      {
        name: RESOURCES[type].label, rows: [fields.map((f) => f.label + (f.required ? ' *' : ''))], widths: fields.map((f) => Math.max(14, f.label.length + 4)),
        lists: fields.map((f, col) => (f.type === 'select' ? { col, values: f.options } : f.type === 'boolean' ? { col, values: ['yes', 'no'] } : null)).filter(Boolean),
        dates: fields.map((f, col) => (f.type === 'date' ? col : null)).filter((c) => c !== null),
      },
      { name: 'How to fill', rows: [['Column', 'What to enter'], ...fields.map((f) => [f.label + (f.required ? ' (required)' : ''), howTo(f)])], widths: [32, 48] },
    ]);
    downloadBlob(`${type}-template.xlsx`, blob);
  };
  const backup = () => run(async () => {
    const { data, business } = await api('export');
    const names = {};
    for (const [t, list] of Object.entries(data)) for (const r of list) names[r.id] = RESOURCES[t] ? recordTitle(t, r) : r.id;
    const sheets = Object.entries(data).filter(([t]) => RESOURCES[t]).map(([t, list]) => {
      const cols = RESOURCES[t].fields;
      const value = (f, v) => (v === undefined || v === null || v === '' ? '' : f.type === 'ref' ? names[v] || v : f.type === 'date' ? { date: v }
        : f.type === 'boolean' ? (v ? 'yes' : 'no') : Array.isArray(v) ? (f.type === 'items' ? v.map((x) => Object.values(x).filter((y) => typeof y !== 'object').join(' ')).join('; ') : v.join('; '))
          : typeof v === 'object' ? JSON.stringify(v) : ['number', 'money'].includes(f.type) ? Number(v) : String(v));
      const extra = list.some((r) => r.total !== undefined) && !cols.some((f) => f.name === 'total') ? [{ name: 'total', label: 'Total', type: 'money' }] : [];
      const all = [...cols, ...extra];
      return { name: RESOURCES[t].label, rows: [[...all.map((f) => f.label), 'Created'], ...list.map((r) => [...all.map((f) => value(f, r[f.name])), { date: String(r.createdAt).slice(0, 10) }])], widths: [...all.map(() => 18), 12] };
    });
    downloadBlob(`${business || 'backup'} backup ${today()}.xlsx`.replace(/[^\w .-]/g, ''), xlsxBlob(sheets.length ? sheets : [{ name: 'Empty', rows: [['Nothing entered yet']] }]));
  });
  const backupJson = () => run(async () => download('backup.json', JSON.stringify(await api('export'), null, 1), 'application/json'));
  return (
    <>
      <div className="page-head"><h1>Import & backup</h1></div>
      <section className="card">
        <h2>Bring in your existing list</h2>
        <p className="muted">Fill in the Excel template, or use your own spreadsheet saved as .xlsx or .csv with column headings in the first row. {region().country === 'US' ? 'Dates can be typed like 12/31/2026.' : 'Dates can be typed like 31-12-2026.'} {region().india && 'States can be a name (Delhi) or a GST code (07).'}</p>
        <label>What is it?<select value={type} onChange={(e) => { setType(e.target.value); setRows([]); setResult(null); }}>{types.map((t) => <option key={t} value={t}>{RESOURCES[t].label}</option>)}</select></label>
        <div className="head-actions">
          <button className="b" onClick={template}>Download Excel template</button>
          <button className="b ghost" onClick={() => download(`${type}-template.csv`, fields.map((f) => `"${f.label}"`).join(','))}>CSV template</button>
        </div>
        <label>Spreadsheet (.xlsx or .csv)<input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => e.target.files[0] && read(e.target.files[0])} /></label>
        {rows.length > 0 && <><p>{rows.length} rows ready. First one: {recordTitle(type, rows[0])}</p><button className="b primary" disabled={busy} onClick={send}>{busy ? 'Importing…' : 'Import'}</button></>}
        {result && <><p><b>{result.imported} imported.</b></p>{result.errors.map((e) => <p key={e} className="late">{e}</p>)}</>}
      </section>
      {user.role === 'owner' && (
        <section className="card">
          <h2>Backup</h2>
          <p className="muted">Download everything you have entered. The Excel file has one sheet per section, ready to open; the JSON file keeps every detail for moving to another system. Uploaded files are not included.</p>
          <div className="head-actions">
            <button className="b primary" disabled={busy} onClick={backup}>Download backup (Excel)</button>
            <button className="b ghost" disabled={busy} onClick={backupJson}>Full backup (JSON)</button>
          </div>
        </section>
      )}
    </>
  );
}

const screens = () => ({ counter: Counter, kitchen: Kitchen, stock: Stock, production: Production, fees: Fees, inventory: Inventory, field: Field, attendance: Attendance, exams: Exams, classes: ClassRegister, queue: Queue });

export default function SpecialistScreen() {
  const { app } = useParams();
  const { org } = useAdmin();
  if (app === 'schedule') return <Schedule />;
  if (app === 'report') return <DayReport />;
  if (app === 'import') return <Import />;
  const Screen = appsFor(INDUSTRIES[org.industry], org.modules?.stock).includes(app) && screens()[app];
  return Screen ? <Screen key={app} /> : <p className="empty">This screen is not part of your edition.</p>;
}

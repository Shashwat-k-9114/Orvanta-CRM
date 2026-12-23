// Generic list, board and record screens, driven entirely by the industry schema.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MANAGERS } from '../../shared/schema.js';
import { computeTotals } from '../../shared/money.js';
import { chargesTax } from '../../shared/region.js';
import { api, useAdmin, useLoad, label, day, cash, today, recordTitle, toCsv, download, RESOURCES, can, showDate, showTime, region } from './lib';
import { I, Sheet, State, Badge, Field, ContactActions } from './ui';
import { compressImage } from './compress';
import { FOLIOS } from '../../shared/specialist.js';
import { useLang, lower } from '../i18n/index.js';
import { Receipt, Prescription, PayPicker, RecordDoc } from './Specialist';

const fieldOf = (type, name) => RESOURCES[type].fields.find((f) => f.name === name);

/** Lookup tables so lists show names instead of ids. */
function useLookups(type) {
  const needs = [...new Set(RESOURCES[type].list.map((k) => fieldOf(type, k)).filter((f) => f?.type === 'ref').map((f) => f.to))];
  const [data, setData] = useState({});
  useEffect(() => {
    Promise.all(needs.map((to) => api(`r/${to}`).then((r) => [to, r.items]).catch(() => [to, []]))).then((rows) => setData(Object.fromEntries(rows)));
  }, [type]); // eslint-disable-line react-hooks/exhaustive-deps
  return data;
}

function Value({ type, name, record, lookups }) {
  const { users } = useAdmin();
  const f = fieldOf(type, name);
  const v = record[name];
  if (name === 'total' || f?.type === 'money') return v === undefined || v === '' ? '' : cash(v);
  if (f?.type === 'ref') return recordTitle(f.to, lookups[f.to]?.find((x) => x.id === v));
  if (f?.type === 'user') return users.find((u) => u.id === v)?.name || '';
  if (f?.type === 'date') return day(v);
  if (['stage', 'status', 'priority', 'direction', 'docType'].includes(name)) return <Badge v={v} />;
  if (f?.type === 'select') return label(v) || '';
  if (Array.isArray(v)) return summarise(f, v);
  if (v && typeof v === 'object') return '';
  return v === 0 ? 0 : v || '';
}

/** A short text for a list of lines, so a list cell never tries to render raw objects. */
function summarise(f, rows) {
  if (f?.type !== 'items') return rows.filter((x) => typeof x !== 'object').join(', ');
  const name = f.columns.find((c) => c.type !== 'number' && c.type !== 'checkbox')?.key;
  const qty = f.columns.find((c) => c.key === 'qty') ? 'qty' : null;
  const parts = rows.slice(0, 3).map((r) => [qty && r[qty] !== undefined ? r[qty] : null, name ? r[name] : null].filter((x) => x !== null && x !== '' && typeof x !== 'object').join(' '));
  return parts.filter(Boolean).join(', ') + (rows.length > 3 ? ` +${rows.length - 3} more` : '');
}

const columnLabel = (type, key) => fieldOf(type, key)?.label || label(key);

function Board({ type, items, lookups, onMove, writable, only }) {
  const navigate = useNavigate();
  const def = RESOURCES[type];
  const group = fieldOf(type, def.board);
  return (
    <div className="kanban">
      {(only ? [only] : group.options).map((option) => {
        const column = items.filter((r) => (r[def.board] || group.options[0]) === option);
        const worth = column.reduce((a, r) => a + (Number(r.value ?? r.amount) || 0), 0);
        return (
          <section key={option} className="kcol" onDragOver={(e) => e.preventDefault()} onDrop={(e) => writable && onMove(e.dataTransfer.getData('text/plain'), option)}>
            <h3><Badge v={option} /> <span>{column.length}{worth ? ` · ${cash(worth)}` : ''}</span></h3>
            {column.map((r) => (
              <article key={r.id} className="kcard" draggable={writable} onDragStart={(e) => e.dataTransfer.setData('text/plain', r.id)} onClick={() => navigate(`/app/r/${type}/${r.id}`)}>
                <b><Link to={`/app/r/${type}/${r.id}`}><Value type={type} name={def.title} record={r} lookups={lookups} /></Link></b>
                <p>{def.list.slice(1, 4).filter((k) => k !== def.board && r[k]).map((k, i) => <span key={k}>{i ? ' · ' : ''}<Value type={type} name={k} record={r} lookups={lookups} /></span>)}</p>
                {r.nextFollowUp && <small className={r.nextFollowUp <= today() ? 'late' : ''}>Follow up {day(r.nextFollowUp)}</small>}
                {type === 'leads' && <ContactActions compact contact={r} links={{ leadId: r.id }} vars={{ interest: r.interest || 'your enquiry' }} />}
                {writable && (
                  <select aria-label="Move to" value={option} onClick={(e) => e.stopPropagation()} onChange={(e) => onMove(r.id, e.target.value)}>
                    {group.options.map((s) => <option key={s} value={s}>{label(s)}</option>)}
                  </select>
                )}
              </article>
            ))}
          </section>
        );
      })}
    </div>
  );
}

function Upload({ preset, onDone, onClose }) {
  const { toast } = useAdmin();
  const [meta, setMeta] = useState({ category: 'other', ...preset });
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const form = new FormData();
      form.set('file', await compressImage(file, 'document'));
      form.set('meta', JSON.stringify(meta));
      await api('files', { method: 'POST', form });
      toast('Document uploaded');
      onDone();
    } catch (err) { toast(err.message, true); setBusy(false); }
  }
  return (
    <Sheet title="Upload document" onClose={onClose}>
      <form onSubmit={save} className="fields">
        <div className="field wide"><label className="field-label" htmlFor="up-file">File (photos are compressed; others up to 4 MB)</label>
          <input id="up-file" type="file" required accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx" onChange={(e) => setFile(e.target.files[0])} /></div>
        {RESOURCES.documents.fields.filter((f) => !f.readOnly).map((f) => (
          <Field key={f.name} field={f.name === 'name' ? { ...f, required: false } : f} value={meta[f.name]} onChange={(v) => setMeta((m) => ({ ...m, [f.name]: v }))} />
        ))}
        <button className="b primary block" disabled={busy}>{busy ? 'Uploading…' : 'Upload'}</button>
      </form>
    </Sheet>
  );
}

const SAMPLE_TYPES = ['customers', 'leads', 'products', 'quotations', 'tasks'];
const IMPORTABLE = ['customers', 'products', 'leads', 'vendors'];

/** An empty list explains what goes here, and offers sample records to a brand-new workspace. */
function EmptyList({ type, def, filtered, writable, onLoaded }) {
  const { user, toast } = useAdmin();
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  if (filtered) return <div className="empty">{t('Nothing matches this search or filter.')}</div>;
  const addSamples = async () => {
    setBusy(true);
    try { const r = await api('x/sample-data', { method: 'POST', body: {} }); toast(`${r.added} sample records added`); onLoaded(); } catch (e) { toast(e.message, true); } finally { setBusy(false); }
  };
  return (
    <div className="empty first-run">
      <p><b>{t('Nothing here yet.')}</b></p>
      {writable && <p>Add your first {lower(def.one)} with <b>New {lower(def.one)}</b>{IMPORTABLE.includes(type) && MANAGERS.includes(user.role) ? <>, or bring a whole list across from Excel under <Link to="/app/x/import">Import & backup</Link></> : ''}.</p>}
      {writable && SAMPLE_TYPES.includes(type) && MANAGERS.includes(user.role) && (
        <>
          <p className="muted">New here? Add a few sample customers, enquiries, items, a quotation and a task to see how everything fits together.</p>
          <button className="b" disabled={busy} onClick={addSamples}>{busy ? 'Adding…' : t('Add sample records')}</button>
          <p className="muted small">{t('Sample records are marked so you can remove them later from Settings.')}</p>
        </>
      )}
    </div>
  );
}

export function RecordList() {
  const { type } = useParams();
  return Object.hasOwn(RESOURCES, type) ? <List key={type} type={type} def={RESOURCES[type]} /> : <div className="empty">Unknown section</div>;
}

function List({ type, def }) {
  const { user, users, toast, entitlement } = useAdmin();
  const { t } = useLang();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useLoad(`r/${type}`);
  const lookups = useLookups(type);
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [upload, setUpload] = useState(false);
  const statusName = def.board || ['status', 'category', 'channel'].find((n) => fieldOf(type, n)?.options);
  const statusField = statusName && fieldOf(type, statusName);
  const filter = params.get('filter') || '';
  const view = params.get('view') || (def.board ? 'board' : 'list');
  const writable = can(user.role, type, 'write');
  const setParam = (k, v) => setParams((p) => { if (v) p.set(k, v); else p.delete(k); return p; }, { replace: true });

  const items = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data?.items || []).filter((r) => (!filter || r[statusName] === filter) && (!term || JSON.stringify(r).toLowerCase().includes(term)));
  }, [data, q, filter, statusName]);

  async function move(id, value) {
    try { await api(`r/${type}/${id}`, { method: 'PUT', body: { [def.board]: value } }); reload(); } catch (e) { toast(e.message, true); }
  }

  const exportCsv = () => download(`${type}-${today()}.csv`, toCsv(
    items.map((r) => ({ ...r, ...Object.fromEntries(def.fields.filter((f) => f.type === 'ref').map((f) => [f.name, recordTitle(f.to, lookups[f.to]?.find((x) => x.id === r[f.name]))])), assignee: users.find((u) => u.id === r.assignee)?.name || '' })),
    def.fields.filter((f) => f.type !== 'items'),
  ));

  return (
    <>
      <div className="page-head">
        <h1>{t(def.label)}</h1>
        <div className="head-actions">
          {MANAGERS.includes(user.role) && entitlement.features.includes('export') && <button className="b ghost" onClick={exportCsv}>{t('Export CSV')}</button>}
          {type === 'deadlines' && writable && region().india && <button className="b" onClick={() => { const month = window.prompt('Add the usual GST, TDS, income tax and ROC due dates for every client, based on the services on each client. Which month? (YYYY-MM)', today().slice(0, 7)); if (month) api('x/compliance-generate', { method: 'POST', body: { month } }).then((r) => { toast(r.made ? `${r.made} deadlines added for ${r.month}` : 'Nothing new to add. Tick services (GST, TDS, ITR, ROC, Audit) on each client.'); reload(); }).catch((e) => toast(e.message, true)); }}>Add the month's deadlines</button>}
          {writable && (def.upload
            ? <button className="b primary" onClick={() => setUpload(true)}><I n="plus" /> {t('Upload')}</button>
            : <Link className="b primary" to={`/app/r/${type}/new`}><I n="plus" /> {t('New')} {lower(t(def.one))}</Link>)}
        </div>
      </div>
      <div className="toolbar">
        <input autoComplete="off" type="search" placeholder={`${t('Search')} ${lower(t(def.label))}…`} aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        {statusField && (
          <select aria-label={`Filter by ${statusField.label}`} value={filter} onChange={(e) => setParam('filter', e.target.value)}>
            <option value="">{t('Any')} {lower(t(statusField.label))}</option>
            {statusField.options.map((o) => <option key={o} value={o}>{t(label(o))}</option>)}
          </select>
        )}
        {def.board && (
          <div className="seg">{['board', 'list'].map((v) => <button key={v} className={view === v ? 'on' : ''} onClick={() => setParam('view', v)}>{t(label(v))}</button>)}</div>
        )}
      </div>
      <State loading={loading && !data} error={error} onRetry={reload}>
        {def.board && view === 'board' ? <Board type={type} items={items} lookups={lookups} onMove={move} writable={writable} only={statusName === def.board ? filter : ''} />
          : !items.length ? <EmptyList type={type} def={def} filtered={Boolean(filter || q)} writable={writable} onLoaded={reload} /> : (
            <ul className="rows">
              <li className="row head" aria-hidden="true">{def.list.map((k) => <span key={k}>{t(columnLabel(type, k))}</span>)}<span /></li>
              {items.map((r) => (
                <li key={r.id} className="row" onClick={() => navigate(`/app/r/${type}/${r.id}`)}>
                  {def.list.map((k, i) => (
                    <span key={k} data-label={columnLabel(type, k)}>
                      {i === 0 ? <Link to={`/app/r/${type}/${r.id}`} onClick={(e) => e.stopPropagation()}><Value type={type} name={k} record={r} lookups={lookups} /></Link> : <Value type={type} name={k} record={r} lookups={lookups} />}
                    </span>
                  ))}
                  <span className="row-end">{['leads', 'customers', 'vendors'].includes(type) && <ContactActions compact contact={r} links={type === 'leads' ? { leadId: r.id } : type === 'customers' ? { customerId: r.id } : {}} />}</span>
                </li>
              ))}
            </ul>
          )}
      </State>
      {upload && <Upload preset={{}} onClose={() => setUpload(false)} onDone={() => { setUpload(false); reload(); }} />}
    </>
  );
}

function Timeline({ links }) {
  const { toast, users } = useAdmin();
  const [key, value] = Object.entries(links)[0];
  const { data, reload } = useLoad('r/activities');
  const [text, setText] = useState('');
  const [kind, setKind] = useState('note');
  useEffect(() => { window.addEventListener('ka-activity', reload); return () => window.removeEventListener('ka-activity', reload); }, [reload]);
  const items = (data?.items || []).filter((a) => a[key] === value);
  async function add(e) {
    e.preventDefault();
    try { await api('r/activities', { method: 'POST', body: { kind, summary: text, ...links } }); setText(''); reload(); } catch (err) { toast(err.message, true); }
  }
  return (
    <section className="card">
      <h2>Timeline</h2>
      <form className="note-form" onSubmit={add}>
        <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)}>{fieldOf('activities', 'kind').options.map((o) => <option key={o} value={o}>{label(o)}</option>)}</select>
        <input autoComplete="off" aria-label="Note" required placeholder="Add a note or log a conversation…" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="b">Add</button>
      </form>
      <ul className="timeline">
        {items.map((a) => <li key={a.id}><Badge v={a.kind} /> <p>{a.summary}</p><small>{showTime(a.createdAt)} {users.find((u) => u.id === a.createdBy)?.name}</small></li>)}
        {!items.length && <li className="muted">No history yet.</li>}
      </ul>
    </section>
  );
}

function Related({ type, filterKey, id, extra = {} }) {
  const { user } = useAdmin();
  const allowed = can(user.role, type, 'read');
  const { data, reload } = useLoad(allowed ? `r/${type}` : null);
  const [upload, setUpload] = useState(false);
  if (!allowed) return null;
  const def = RESOURCES[type];
  const items = (data?.items || []).filter((r) => r[filterKey] === id);
  const query = new URLSearchParams({ [filterKey]: id, ...Object.fromEntries(Object.entries(extra).filter(([k, v]) => v && fieldOf(type, k))) });
  return (
    <section className="card">
      <h2>{def.label} <span className="count">{items.length}</span>
        {can(user.role, type, 'write') && (def.upload
          ? <button className="b ghost" onClick={() => setUpload(true)}><I n="plus" /> Upload</button>
          : <Link className="b ghost" to={`/app/r/${type}/new?${query}`}><I n="plus" /> Add</Link>)}
      </h2>
      <ul className="mini">
        {items.map((r) => {
          const title = fieldOf(type, def.title)?.type === 'ref' ? def.one : recordTitle(type, r);
          const value = r.total ?? r.amount;
          return (
            <li key={r.id}>
              <Link to={`/app/r/${type}/${r.id}`}>{r.number && title !== r.number ? `${r.number} · ` : ''}{title}{r.date ? ` · ${day(r.date)}` : ''}</Link>
              <span>{value !== undefined && value !== '' && cash(value)} <Badge v={r.status || r.stage} /></span>
            </li>
          );
        })}
        {!items.length && <li className="muted">None yet.</li>}
      </ul>
      {upload && <Upload preset={{ [filterKey]: id }} onClose={() => setUpload(false)} onDone={() => { setUpload(false); reload(); }} />}
    </section>
  );
}

/** Every resource that links back to this one, found from the schema. */
function Connected({ type, id, record }) {
  const links = Object.entries(RESOURCES).flatMap(([key, def]) => (key === 'activities' ? [] : def.fields.filter((f) => f.type === 'ref' && f.to === type).slice(0, 1).map((f) => [key, f.name])));
  const timelineKey = { leads: 'leadId', customers: 'customerId', orders: 'orderId' }[type];
  if (!links.length && !timelineKey) return null;
  return (
    <div className="cols">
      {timelineKey && <Timeline links={{ [timelineKey]: id }} />}
      <div>
        {links.map(([key, filterKey]) => <Related key={key} type={key} filterKey={filterKey} id={id} extra={{ customerId: filterKey !== 'customerId' ? record.customerId : undefined }} />)}
      </div>
    </div>
  );
}

function Totals({ record, registered }) {
  const t = computeTotals(registered ? record : { ...record, gstRate: 0, tcsRate: 0 });
  return (
    <div className="stats sticky-total" aria-live="polite">
      <div><small>Subtotal</small><b>{cash(t.subtotal)}</b></div>
      {t.discount > 0 && <div><small>Discount{t.discountPct ? ` (${t.discountPct}%)` : ''}</small><b>−{cash(t.discount)}</b></div>}
      <div><small>{region().tax}</small><b>{cash(t.gst)}</b></div>
      <div><small>Client total</small><b>{cash(t.total)}</b></div>
      <div className="internal"><small>Margin (internal)</small><b className={t.margin < 0 ? 'late' : ''}>{cash(t.margin)} ({t.marginPct}%)</b></div>
    </div>
  );
}

export function RecordDetail() {
  const { type, id } = useParams();
  return Object.hasOwn(RESOURCES, type) ? <Detail key={`${type}/${id}`} type={type} id={id} def={RESOURCES[type]} /> : <div className="empty">Unknown section</div>;
}

function Detail({ type, id, def }) {
  const { user, org, toast } = useAdmin();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [folio, setFolio] = useState(null);
  const [mode, setMode] = useState('cash');
  const [printing, setPrinting] = useState(false);
  const isNew = id === 'new';
  const { data, loading, error, reload } = useLoad(isNew ? null : `r/${type}/${id}`);
  const [form, setForm] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isNew) {
      const preset = {};
      for (const f of def.fields) {
        if (f.default !== undefined) preset[f.name] = f.default;
        if (params.get(f.name)) preset[f.name] = params.get(f.name);
      }
      if (fieldOf(type, 'date')) preset.date ??= today();
      if (type === 'leads') preset.assignee ??= user.id;
      setForm(preset);
    } else if (data) { setForm(data); setDirty(false); }
  }, [data, isNew]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const customerId = type === 'customers' ? null : form?.customerId;
  const customer = useLoad(!isNew && customerId && can(user.role, 'customers', 'read') ? `r/customers/${customerId}` : null).data;

  if (!form) return <State loading={loading} error={error} onRetry={reload} />;

  const writable = can(user.role, type, 'write') && !(def.upload && isNew);
  const set = (name, value) => { setForm((f) => ({ ...f, [name]: value })); setDirty(true); };
  const payload = (source) => Object.fromEntries(def.fields.filter((f) => !f.readOnly && source[f.name] !== undefined).map((f) => [f.name, f.type === 'lines' ? (source[f.name] || []).map((x) => x.trim()).filter(Boolean) : source[f.name]]));

  async function run(fn) {
    setBusy(true);
    try { await fn(); } catch (e) { toast(e.message, true); } finally { setBusy(false); }
  }
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      const saved = await api(isNew ? `r/${type}` : `r/${type}/${id}`, { method: isNew ? 'POST' : 'PUT', body: payload(form) });
      toast('Saved');
      setDirty(false);
      if (isNew) navigate(`/app/r/${type}/${saved.id}`, { replace: true });
      else setForm(saved);
    });
  };
  const remove = () => window.confirm(`Delete this ${lower(def.one)}?`) && run(async () => {
    await api(`r/${type}/${id}`, { method: 'DELETE' });
    toast('Deleted');
    navigate(`/app/r/${type}`);
  });
  const convert = (target) => run(async () => {
    const out = await api(`r/${type}/${id}/convert`, { method: 'POST', body: {} });
    navigate(`/app/r/${target}/${out.id}`);
  });
  const shareUrl = form.shareToken ? `${window.location.origin}/share/${form.shareToken}` : '';
  const share = (revoke) => run(async () => {
    if (dirty) throw new Error('Save your changes before sharing');
    const { token } = await api(`r/${type}/${id}/share`, { method: 'POST', body: { revoke } });
    setForm((f) => ({ ...f, shareToken: token }));
    if (type === 'quotations' && token && form.status === 'draft') setForm(await api(`r/${type}/${id}`, { method: 'PUT', body: { status: 'sent' } }));
    toast(revoke ? 'Link switched off' : 'Client link ready');
  });

  const registered = chargesTax(org.company, region());
  const noGst = def.shareable && !registered;
  const rule = FOLIOS[org.industry];
  const billable = !isNew && rule?.type === type && !form.billId && form.status !== 'cancelled';
  const openFolio = () => run(async () => {
    if (dirty) throw new Error('Save your changes before billing');
    setFolio(await api('x/bill', { method: 'POST', body: { id, dryRun: true } }));
  });
  const settle = () => run(async () => {
    const sale = await api('x/bill', { method: 'POST', body: { id, mode } });
    setFolio(null);
    navigate(`/app/r/sales/${sale.id}`);
  });

  const contact = ['leads', 'customers', 'vendors'].includes(type) ? form : customer;
  const links = type === 'leads' ? { leadId: id } : type === 'customers' ? { customerId: id } : customerId ? { customerId } : {};
  const title = fieldOf(type, def.title)?.type === 'ref' ? def.one : recordTitle(type, form);

  return (
    <>
      <div className="page-head">
        <Link className="icon-btn" to={`/app/r/${type}`} aria-label={`Back to ${def.label}`}><I n="back" /></Link>
        <h1>{isNew ? `New ${lower(def.one)}` : title} {!isNew && <Badge v={form.stage || form.status} />}</h1>
      </div>

      {!isNew && (
        <div className="record-bar">
          {contact && <ContactActions contact={contact} links={links} vars={{ link: shareUrl, amount: form.total ? cash(form.total) : '', interest: form.interest || 'your enquiry' }} />}
          <div className="head-actions">
            {type === 'leads' && <button className="b" disabled={busy} onClick={() => convert('customers')}>Convert to {lower(RESOURCES.customers.one)}</button>}
            {type === 'quotations' && can(user.role, 'orders', 'write') && <button className="b primary" disabled={busy || dirty} onClick={() => convert('orders')}>Convert to {lower(RESOURCES.orders.one)}</button>}
            {type === 'orders' && can(user.role, 'invoices', 'write') && <button className="b" disabled={busy} onClick={() => convert('invoices')}>Raise invoice</button>}
            {type === 'orders' && RESOURCES.timelog && can(user.role, 'invoices', 'write') && <button className="b" disabled={busy} onClick={() => run(async () => { const inv = await api('x/bill-time', { method: 'POST', body: { orderId: id } }); toast(`Invoice ${inv.number} raised`); navigate(`/app/r/invoices/${inv.id}`); })}>Bill unbilled hours</button>}
            {billable && <button className="b primary" disabled={busy} onClick={openFolio}>{rule.action}</button>}
            {type === 'sales' && <button className="b primary" onClick={() => setPrinting(true)}>Print receipt</button>}
            {type === 'sales' && form.status === 'due' && (region().india ? ['cash', 'upi', 'card'] : ['cash', 'card', 'bank-transfer']).map((m) => <button key={m} className="b" disabled={busy} onClick={() => run(async () => { await api('x/sale-collect', { method: 'POST', body: { id, mode: m } }); reload(); toast('Payment recorded'); })}>Paid by {lower(label(m))}</button>)}
            {type === 'sales' && form.status !== 'cancelled' && MANAGERS.includes(user.role) && <button className="b ghost danger" disabled={busy} onClick={() => { const reason = window.prompt('Why is this bill being cancelled? Stock and money will be reversed.'); if (reason) run(async () => { await api('x/sale-void', { method: 'POST', body: { id, reason } }); reload(); toast('Bill cancelled'); }); }}>Cancel bill</button>}
            {type === 'visits' && <button className="b primary" onClick={() => setPrinting(true)}>Print prescription</button>}
            {def.doc && type !== 'visits' && <button className="b" onClick={() => setPrinting(true)}>Print {lower(def.doc.title || def.one)}</button>}
            {def.upload && <a className="b primary" href={`/api/files/${id}`}>Download {form.fileName}</a>}
          </div>
        </div>
      )}

      {type === 'rooms' && !isNew && (
        <section className="card share">
          <p>Paste this link into Airbnb, Booking.com or your channel manager as an imported calendar, so a booking here closes the room there.</p>
          <input autoComplete="off" readOnly aria-label="Room calendar link" value={`${window.location.origin}/api/public/ical/${org.publicKey}/${id}.ics`} onFocus={(e) => e.target.select()} />
          <button className="b" onClick={() => navigator.clipboard.writeText(`${window.location.origin}/api/public/ical/${org.publicKey}/${id}.ics`).then(() => toast('Link copied'))}>Copy</button>
          <button className="b" disabled={busy} onClick={() => run(async () => { const r = await api('connectors/ical/pull', { method: 'POST' }); toast(r.added ? `${r.added} booking-site reservations added` : 'Calendars are up to date'); })}>Sync booking sites now</button>
        </section>
      )}
      {def.shareable && !isNew && (
        <section className="card share">
          {shareUrl ? (
            <>
              <input autoComplete="off" readOnly aria-label="Client link" value={shareUrl} onFocus={(e) => e.target.select()} />
              <button className="b" onClick={() => navigator.clipboard.writeText(shareUrl).then(() => toast('Link copied'))}>Copy</button>
              <a className="b" href={shareUrl} target="_blank" rel="noopener noreferrer">Preview / PDF</a>
              <button className="b ghost danger" onClick={() => share(true)}>Switch off</button>
            </>
          ) : <><p>Create a private link the client can open, print or save as PDF. Costs and margins are never shown.</p><button className="b primary" disabled={busy} onClick={() => share(false)}>Create client link</button></>}
        </section>
      )}

      <form className="card" onSubmit={save}>
        <fieldset className="fields" disabled={!writable}>
          {def.fields.filter((f) => !(isNew && f.readOnly)).map((f) => (noGst && ['gstRate', 'tcsRate'].includes(f.name)
            ? <Field key={f.name} field={{ ...f, help: region().india ? <>No GST is charged until your GSTIN is added in <Link to="/app/settings">Settings</Link>. A business that is not registered for GST cannot charge it.</> : <>No {region().tax} is charged until you add your tax details in <Link to="/app/settings">Settings</Link>.</> }} value={0} onChange={() => {}} disabled />
            : <Field key={f.name} field={f} value={form[f.name]} onChange={(v) => set(f.name, v)} disabled={!writable} />))}
        </fieldset>
        {['quotations', 'invoices'].includes(type) && <Totals record={form} registered={registered} />}
        {writable && (
          <div className="save-bar">
            <button className="b primary" disabled={busy || (!dirty && !isNew)}>{busy ? 'Saving…' : isNew ? `Create ${lower(def.one)}` : 'Save changes'}</button>
            {!isNew && !def.noDelete && (MANAGERS.includes(user.role) || type === 'tasks') && <button type="button" className="b ghost danger" disabled={busy} onClick={remove}>Delete</button>}
          </div>
        )}
      </form>

      {!isNew && <Connected type={type} id={id} record={form} />}
      {folio && (
        <Sheet title={rule.action} onClose={() => setFolio(null)}>
          <ul className="mini">{folio.lines.map((l, i) => <li key={i}><span>{l.qty} × {l.desc}</span><b>{cash(l.qty * l.price)}</b></li>)}</ul>
          <p className="grand">{cash(folio.total)}</p>
          <PayPicker total={folio.total} mode={mode} setMode={setMode} credit={Boolean(form.customerId)} />
          <button className="b primary block" disabled={busy} onClick={settle}>Save bill</button>
        </Sheet>
      )}
      {printing && type === 'sales' && <Receipt sale={form} onClose={() => setPrinting(false)} />}
      {printing && type === 'visits' && <Prescription visit={form} onClose={() => setPrinting(false)} />}
      {printing && def.doc && !['sales', 'visits'].includes(type) && <RecordDoc type={type} record={form} onClose={() => setPrinting(false)} />}
    </>
  );
}

import { useEffect, useId, useRef, useState } from 'react';
import { api, useAdmin, useLoad, label, region, phoneDigits, fill, BUILTIN_TEMPLATES, recordTitle, RESOURCES } from './lib';
import { lower } from '../i18n/index.js';
import { cleanId, idProblem } from '../../shared/taxids.js';
import { MAX_LENGTH } from '../../shared/schema.js';

const PATHS = {
  home: 'M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10',
  inbox: 'M3 13l3-8h12l3 8v6H3zM3 13h5l2 3h4l2-3h5',
  users: 'M9 11a4 4 0 100-8 4 4 0 000 8zm-7 10a7 7 0 0114 0M17 4a4 4 0 010 7m5 10a7 7 0 00-4-6',
  check: 'M4 12l5 5L20 6',
  clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zm0 4v5l3 2',
  map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14m6-12v14',
  quote: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7M9 7h3',
  case: 'M3 8h18v12H3zM9 8V4h6v4M3 13h18',
  calendar: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
  receipt: 'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6',
  rupee: 'M7 4h11M7 9h11M7 4c8 0 8 10 0 10l8 7',
  wallet: 'M3 7h16a2 2 0 012 2v10H3V5h14M16 14h2',
  truck: 'M3 6h11v10H3zm11 4h4l3 3v3h-7M7 19a2 2 0 100-4 2 2 0 000 4zm10 0a2 2 0 100-4 2 2 0 000 4z',
  chat: 'M4 4h16v12H9l-5 4z',
  file: 'M6 3h8l5 5v13H6zM14 3v5h5',
  globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18-3-3-3-15 0-18',
  gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zm0-6v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6l2.1 2.1m0-12.8l-2.1 2.1m-8.6 8.6l-2.1 2.1',
  plus: 'M12 5v14M5 12h14',
  menu: 'M4 6h16M4 12h16M4 18h16',
  fold: 'M7 10l5 5 5-5',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zm5 12l5 5',
  phone: 'M5 3h4l2 5-3 2a11 11 0 006 6l2-3 5 2v4a2 2 0 01-2 2C10 21 3 14 3 5a2 2 0 012-2z',
  mail: 'M3 5h18v14H3zM3 7l9 7 9-7',
  sms: 'M4 4h16v12H9l-5 4zM8 10h.01M12 10h.01M16 10h.01',
  wa: 'M4 20l1.5-4.5A8.5 8.5 0 1112 20.5a8.5 8.5 0 01-3.8-.9zM9 8c0 4 3 7 7 7l1-2-2.5-1-1 1c-1.5-.5-2.5-1.5-3-3l1-1L10.500 7z',
  x: 'M6 6l12 12M18 6L6 18',
  up: 'M12 19V5m-6 6l6-6 6 6',
  down: 'M12 5v14m-6-6l6 6 6-6',
  back: 'M19 12H5m6-6l-6 6 6 6',
  chart: 'M4 20V4m0 16h16M8 16v-5m4 5V8m4 8v-3',
};
export const I = ({ n }) => (
  <svg className="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[n] || PATHS.file} /></svg>
);

export function Sheet({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el.open) el.showModal();
  }, []);
  return (
    <dialog ref={ref} className="sheet" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="sheet-in">
        <header><h2>{title}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><I n="x" /></button></header>
        {children}
      </div>
    </dialog>
  );
}

export const State = ({ loading, error, onRetry, children }) => {
  if (error) return <div className="empty error" role="alert">{error} {onRetry && <button className="b" onClick={onRetry}>Retry</button>}</div>;
  if (loading) return <div className="empty"><span className="spin" /></div>;
  return children;
};

export const Badge = ({ v }) => (v ? <span className={`badge s-${v}`}>{label(v)}</span> : null);

function RefSelect({ id, to, value, onChange, required, disabled }) {
  const { data } = useLoad(`r/${to}`);
  const items = data?.items || [];
  return (
    <>
    <select id={id} value={value || ''} required={required} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      <option value="" disabled={required}>{required ? `Choose ${lower(RESOURCES[to]?.one || 'item')}…` : 'None'}</option>
      {value && !items.some((i) => i.id === value) && <option value={value}>(current)</option>}
      {items.map((i) => <option key={i.id} value={i.id}>{recordTitle(to, i)}{i.number && RESOURCES[to].title !== 'number' ? ` (${i.number})` : ''}{i.phone ? ` · ${i.phone}` : ''}</option>)}
    </select>
    {required && data && !items.length && RESOURCES[to] && <small className="hint">No {lower(RESOURCES[to].label)} yet. <a href={`/app/r/${to}/new`}>Add one first</a>.</small>}
    </>
  );
}

export const Lines = ({ id, value, onChange, rows = 4 }) => (
  <textarea autoComplete="off" id={id} rows={rows} value={(value || []).join('\n')} placeholder="One per line"
    onChange={(e) => onChange(e.target.value.split('\n'))} />
);

function Items({ columns, value, onChange, disabled }) {
  const rows = value || [];
  const set = (i, k, v) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div className="items">
      {rows.map((row, i) => (
        <div className="item-row" key={i}>
          {columns.map((c) => (
            <label key={c.key} className={`col-${c.type} col-${c.key}`}>
              <span>{c.label}{c.internal ? ' (internal)' : ''}</span>
              {c.type === 'select' ? (
                <select value={row[c.key] || ''} disabled={disabled} onChange={(e) => set(i, c.key, e.target.value)}><option value="">None</option>{c.options.map((o) => <option key={o} value={o}>{label(o)}</option>)}</select>
              ) : c.type === 'product' ? (
                <RefSelect to="products" value={row[c.key]} disabled={disabled} onChange={(v) => set(i, c.key, v)} />
              ) : c.type === 'checkbox' ? (
                <input type="checkbox" checked={!!row[c.key]} disabled={disabled} onChange={(e) => set(i, c.key, e.target.checked)} />
              ) : (
                <input type={c.type} min={c.type === 'number' ? 0 : undefined} step="any" autoComplete="off" maxLength={c.type === 'number' ? undefined : MAX_LENGTH.text} disabled={disabled} value={row[c.key] ?? ''} onChange={(e) => set(i, c.key, e.target.value)} />
              )}
            </label>
          ))}
          {!disabled && <button type="button" className="icon-btn" aria-label="Remove row" onClick={() => onChange(rows.filter((_, j) => j !== i))}><I n="x" /></button>}
        </div>
      ))}
      {!disabled && <button type="button" className="b ghost" onClick={() => onChange([...rows, columns.some((c) => c.key === 'qty') ? { qty: 1 } : {}])}><I n="plus" /> Add row</button>}
    </div>
  );
}

/** GSTIN (15) or PAN (10): fixed length, upper case, checked as you type. */
export function TaxIdInput({ kind, value, onChange, ...rest }) {
  const length = kind === 'pan' ? 10 : 15;
  const problem = value && cleanId(value).length === length ? idProblem(kind, value) : '';
  return (
    <>
      <input {...rest} value={value ?? ''} maxLength={length} minLength={length} autoCapitalize="characters" autoComplete="off" spellCheck={false}
        placeholder={kind === 'pan' ? 'ABCPE1234F' : '27ABCPE1234F1ZB'} pattern={kind === 'pan' ? '[A-Z]{5}[0-9]{4}[A-Z]' : '[0-9]{2}[A-Z0-9]{13}'}
        title={kind === 'pan' ? 'PAN: exactly 10 characters, like ABCPE1234F' : 'GSTIN: exactly 15 characters, like 27ABCPE1234F1ZB'}
        aria-invalid={problem ? 'true' : undefined} className="taxid"
        onChange={(e) => onChange(cleanId(e.target.value).slice(0, length))} />
      <small className={problem ? 'bad' : 'muted'}>{problem || `${cleanId(value).length}/${length} characters`}</small>
    </>
  );
}

export function Field({ field, value, onChange, disabled }) {
  const id = useId();
  const { users } = useAdmin();
  const off = disabled || field.readOnly;
  // Browsers offer whatever was typed into "similar" boxes before; only phone and email boxes get suggestions, and only of their own kind.
  const autoComplete = { phone: 'tel', email: 'email' }[field.type] || 'off';
  const common = { id, name: field.name, autoComplete, disabled: off, required: field.required, value: value ?? '', onChange: (e) => onChange(e.target.value) };
  let input;
  switch (field.type) {
    case 'textarea': input = <textarea rows="3" maxLength={MAX_LENGTH.textarea} {...common} />; break;
    case 'phone': input = <input type="tel" inputMode="tel" maxLength={MAX_LENGTH.phone} pattern="\+?[0-9 \(\)\-]{6,20}" title="Digits only, with an optional + and spaces" placeholder={region().india ? '98765 43210' : `+${region().dial} …`} {...common} onChange={(e) => onChange(e.target.value.replace(/[^0-9+ ()-]/g, ''))} />; break;
    case 'digits': input = <input type="text" inputMode="numeric" maxLength={field.length ? field.length + 3 : 20} pattern={field.length ? `[0-9 \\-]{${field.length},${field.length + 3}}` : '[0-9 \\-]+'} title={field.length ? `${field.length} digits` : 'Digits only'} placeholder={field.length ? '0'.repeat(field.length) : ''} {...common} onChange={(e) => onChange(e.target.value.replace(/[^0-9 -]/g, ''))} />; break;
    case 'select': input = <select {...common}>{!field.default && <option value="">Choose</option>}{field.options.map((o) => <option key={o} value={o}>{label(o)}</option>)}</select>; break;
    case 'user': input = <select {...common}><option value="">Unassigned</option>{users.filter((u) => u.active || u.id === value).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>; break;
    case 'ref': input = <RefSelect id={id} to={field.to} value={value} onChange={onChange} required={field.required} disabled={off} />; break;
    case 'boolean': input = <input id={id} type="checkbox" disabled={off} checked={!!value} onChange={(e) => onChange(e.target.checked)} />; break;
    case 'lines': input = <Lines id={id} value={value} onChange={onChange} />; break;
    case 'items': input = <Items columns={field.columns} value={value} onChange={onChange} disabled={off} />; break;
    case 'gstin': case 'pan': input = <TaxIdInput kind={field.type} {...common} onChange={onChange} />; break;
    default: {
      const type = { number: 'number', money: 'number', date: 'date', time: 'time', email: 'email' }[field.type] || 'text';
      input = <input type={type} min={type === 'number' ? 0 : undefined} step={type === 'number' ? 'any' : undefined} maxLength={MAX_LENGTH[field.type] || (type === 'text' ? MAX_LENGTH.text : undefined)} {...common} />;
    }
  }
  const wide = ['textarea', 'items', 'lines'].includes(field.type);
  const Wrap = ['items'].includes(field.type) ? 'span' : 'label';
  return (
    <div className={`field${wide ? ' wide' : ''}${field.type === 'boolean' ? ' check' : ''}`}>
      <Wrap className="field-label" htmlFor={Wrap === 'label' ? id : undefined}>{field.label}{field.required ? ' *' : ''}</Wrap>
      {input}
      {field.help && <small>{field.help}</small>}
    </div>
  );
}

/** Message composer: template → WhatsApp / SMS / email on the device, and logs it on the timeline. */
function Compose({ channel, contact, vars, links, onClose }) {
  const { user, org, toast } = useAdmin();
  const saved = useLoad('r/templates').data?.items || [];
  const templates = [...saved, ...BUILTIN_TEMPLATES].filter((t) => t.channel === channel);
  const all = { name: contact.name?.split(' ')[0] || 'there', me: user.name, business: org.name, interest: 'your enquiry', ...vars };
  const [text, setText] = useState('');
  const [subject, setSubject] = useState(org.name);
  const digits = phoneDigits(contact.phone);
  const href = channel === 'whatsapp' ? `https://wa.me/${phoneDigits(contact.whatsapp || contact.phone)}?text=${encodeURIComponent(text)}`
    : channel === 'sms' ? `sms:+${digits}?body=${encodeURIComponent(text)}`
      : `mailto:${contact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  function sent() {
    api('r/activities', { method: 'POST', body: { kind: channel, summary: text.slice(0, 2000) || `${label(channel)} opened`, ...links } })
      .then(() => { toast('Logged on the timeline'); window.dispatchEvent(new Event('ka-activity')); })
      .catch((e) => toast(e.message, true));
    onClose();
  }
  return (
    <Sheet title={`${channel === 'whatsapp' ? 'WhatsApp' : label(channel)} ${contact.name || ''}`} onClose={onClose}>
      <div className="chips">{templates.map((t) => <button type="button" key={t.id} className="chip" onClick={() => { setText(fill(t.body, all)); if (t.subject) setSubject(fill(t.subject, all)); }}>{t.name}</button>)}</div>
      {channel === 'email' && <label>Subject<input autoComplete="off" value={subject} onChange={(e) => setSubject(e.target.value)} /></label>}
      <label>Message<textarea autoComplete="off" rows="7" value={text} onChange={(e) => setText(e.target.value)} /></label>
      <a className="b primary block" href={href} target={channel === 'whatsapp' ? '_blank' : undefined} rel="noopener noreferrer" onClick={sent}>Open {channel === 'whatsapp' ? 'WhatsApp' : channel === 'sms' ? 'Messages' : 'Email'}</a>
    </Sheet>
  );
}

export function ContactActions({ contact, links = {}, vars = {}, compact }) {
  const [channel, setChannel] = useState('');
  const { toast } = useAdmin();
  if (!contact) return null;
  const phone = phoneDigits(contact.phone || contact.whatsapp);
  const call = () => api('r/activities', { method: 'POST', body: { kind: 'call', summary: `Called ${contact.name || phone}`, ...links } })
    .then(() => window.dispatchEvent(new Event('ka-activity'))).catch((e) => toast(e.message, true));
  return (
    <div className={`actions${compact ? ' compact' : ''}`} onClick={(e) => e.stopPropagation()}>
      {phone && <a className="act call" href={`tel:+${phone}`} onClick={call} aria-label="Call"><I n="phone" /><span>Call</span></a>}
      {phone && <button type="button" className="act wa" onClick={() => setChannel('whatsapp')} aria-label="WhatsApp"><I n="wa" /><span>WhatsApp</span></button>}
      {phone && <button type="button" className="act sms" onClick={() => setChannel('sms')} aria-label="Text message"><I n="sms" /><span>Text</span></button>}
      {contact.email && <button type="button" className="act mail" onClick={() => setChannel('email')} aria-label="Email"><I n="mail" /><span>Email</span></button>}
      {channel && <Compose channel={channel} contact={contact} vars={vars} links={links} onClose={() => setChannel('')} />}
    </div>
  );
}

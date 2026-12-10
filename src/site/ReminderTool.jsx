// Free public tool. Everything happens in the browser; nothing is sent to us or stored.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BRAND } from '../../shared/brand.js';

const TONES = {
  gentle: {
    en: (v) => `Hi ${v.name}, a gentle reminder from ${v.biz}: ₹${v.amount} is pending. Could you clear it when convenient? Thank you.`,
    hi: (v) => `नमस्ते ${v.name} जी, ${v.biz} की ओर से एक विनम्र याद: ₹${v.amount} बाकी हैं। सुविधा से भुगतान कर दीजिए। धन्यवाद।`,
  },
  firm: {
    en: (v) => `Hello ${v.name}, ₹${v.amount} due to ${v.biz} is still unpaid. Please pay by today or reply with a date.`,
    hi: (v) => `नमस्ते ${v.name} जी, ${v.biz} के ₹${v.amount} अभी तक बाकी हैं। कृपया आज भुगतान करें या तारीख बताएँ।`,
  },
};

export default function ReminderTool() {
  const [v, setV] = useState({ biz: '', name: '', amount: '', phone: '', upi: '' });
  const [tone, setTone] = useState('gentle');
  const [lang, setLang] = useState('en');
  const [copied, setCopied] = useState(false);
  const amount = Number(v.amount) > 0 ? Number(v.amount).toLocaleString('en-IN') : '___';
  const message = TONES[tone][lang]({ name: v.name || '___', biz: v.biz || '___', amount }) + (v.upi ? `\nUPI: ${v.upi}` : '');
  const digits = v.phone.replace(/\D/g, '');
  const phone = digits.length === 10 ? `91${digits}` : digits;
  const ready = v.biz && v.name && Number(v.amount) > 0;
  const field = (key, text, props) => <label>{text}<input value={v[key]} onChange={(e) => { setV({ ...v, [key]: e.target.value }); setCopied(false); }} {...props} /></label>;
  const copy = () => navigator.clipboard?.writeText(message).then(() => setCopied(true), () => {});
  return (
    <section className="block tool">
      <div className="wrap">
        <h1>Payment reminder maker</h1>
        <p className="lede">Free, with no account. Write a polite WhatsApp payment reminder in English or Hindi. What you type stays on your device.</p>
        <div className="tool-grid">
          <form className="form" onSubmit={(e) => e.preventDefault()}>
            {field('biz', 'Your business name', { maxLength: 80 })}
            {field('name', 'Customer name', { maxLength: 60 })}
            {field('amount', 'Amount due (₹)', { type: 'number', min: 1, inputMode: 'decimal' })}
            {field('phone', 'Their WhatsApp number (optional)', { type: 'tel', maxLength: 15 })}
            {field('upi', 'Your UPI ID (optional)', { maxLength: 80 })}
          </form>
          <div className="tool-out">
            <div className="toggle">{['gentle', 'firm'].map((t) => <button type="button" key={t} aria-pressed={tone === t} onClick={() => setTone(t)}>{t === 'gentle' ? 'Gentle' : 'Firm'}</button>)}
              {[['en', 'English'], ['hi', 'हिंदी']].map(([k, t]) => <button type="button" key={k} aria-pressed={lang === k} onClick={() => setLang(k)}>{t}</button>)}</div>
            <p className="bubble" lang={lang}>{message}</p>
            <div className="actions">
              {ready ? <a className="btn big wa-btn" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${phone}?text=${encodeURIComponent(message)}`}>Open in WhatsApp</a> : <button type="button" className="btn big" disabled>Fill in the first three</button>}
              <button type="button" className="btn ghost big" disabled={!ready} onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
            </div>
          </div>
        </div>
        <p className="fine">Tired of remembering who to remind? {BRAND.name} keeps the list for you. <Link to="/signup">Start free</Link></p>
      </div>
    </section>
  );
}

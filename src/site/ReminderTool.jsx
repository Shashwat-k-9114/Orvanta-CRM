// Free public tool. Everything happens in the browser; nothing is sent to us or stored.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BRAND } from '../../shared/brand.js';
import { dialDigits, formatMoney } from '../../shared/region.js';
import { useVisitor } from './visitor';

const LANGS = [['en', 'English'], ['hi', 'हिन्दी'], ['es', 'Español'], ['ar', 'العربية'], ['fr', 'Français'], ['de', 'Deutsch'], ['pt', 'Português']];
const TONES = {
  gentle: {
    en: (v) => `Hi ${v.name}, a gentle reminder from ${v.biz}: ${v.amount} is pending. Could you clear it when convenient? Thank you.`,
    hi: (v) => `नमस्ते ${v.name} जी, ${v.biz} की ओर से एक विनम्र याद: ${v.amount} बाकी हैं। सुविधा से भुगतान कर दीजिए। धन्यवाद।`,
    es: (v) => `Hola, ${v.name}. Un recordatorio amable de ${v.biz}: queda pendiente ${v.amount}. ¿Podría pagarlo cuando le venga bien? Gracias.`,
    ar: (v) => `مرحباً ${v.name}، تذكير لطيف من ${v.biz}: ما زال مبلغ ${v.amount} مستحقاً. هل يمكنك تسديده في الوقت المناسب لك؟ شكراً لك.`,
    fr: (v) => `Bonjour ${v.name}, un petit rappel de ${v.biz} : ${v.amount} restent à régler. Pourriez-vous le faire dès que possible ? Merci.`,
    de: (v) => `Hallo ${v.name}, eine freundliche Erinnerung von ${v.biz}: ${v.amount} sind noch offen. Können Sie das bei Gelegenheit begleichen? Vielen Dank.`,
    pt: (v) => `Olá, ${v.name}. Um lembrete de ${v.biz}: falta pagar ${v.amount}. Consegue pagar quando for conveniente? Obrigado.`,
  },
  firm: {
    en: (v) => `Hello ${v.name}, ${v.amount} due to ${v.biz} is still unpaid. Please pay by today or reply with a date.`,
    hi: (v) => `नमस्ते ${v.name} जी, ${v.biz} के ${v.amount} अभी तक बाकी हैं। कृपया आज भुगतान करें या तारीख बताएँ।`,
    es: (v) => `Hola, ${v.name}. Los ${v.amount} que debe a ${v.biz} siguen sin pagarse. Pague hoy, por favor, o responda con una fecha.`,
    ar: (v) => `مرحباً ${v.name}، مبلغ ${v.amount} المستحق لـ ${v.biz} لم يُدفع بعد. يرجى الدفع اليوم أو الرد بموعد محدد.`,
    fr: (v) => `Bonjour ${v.name}, la somme de ${v.amount} due à ${v.biz} n’est toujours pas réglée. Merci de payer aujourd’hui ou de répondre avec une date.`,
    de: (v) => `Hallo ${v.name}, ${v.amount} an ${v.biz} sind noch nicht bezahlt. Bitte zahlen Sie heute oder nennen Sie uns ein Datum.`,
    pt: (v) => `Olá, ${v.name}. Os ${v.amount} devidos a ${v.biz} continuam em aberto. Pague hoje, por favor, ou responda com uma data.`,
  },
};

export default function ReminderTool() {
  const visitor = useVisitor();
  const [v, setV] = useState({ biz: '', name: '', amount: '', phone: '', upi: '' });
  const [tone, setTone] = useState('gentle');
  const [lang, setLang] = useState('en');
  const [copied, setCopied] = useState(false);
  const amount = Number(v.amount) > 0 ? formatMoney(Number(v.amount), visitor) : '___';
  const message = TONES[tone][lang]({ name: v.name || '___', biz: v.biz || '___', amount }) + (v.upi ? `\n${visitor.india && !/^https?:/.test(v.upi) ? 'UPI: ' : ''}${v.upi}` : '');
  const phone = dialDigits(v.phone, visitor);
  const ready = v.biz && v.name && Number(v.amount) > 0;
  const field = (key, text, props) => <label>{text}<input value={v[key]} onChange={(e) => { setV({ ...v, [key]: e.target.value }); setCopied(false); }} {...props} /></label>;
  const copy = () => navigator.clipboard?.writeText(message).then(() => setCopied(true), () => {});
  return (
    <section className="block tool">
      <div className="wrap">
        <h1>Payment reminder maker</h1>
        <p className="lede">Free, with no account. Write a polite WhatsApp payment reminder in seven languages. What you type stays on your device.</p>
        <div className="tool-grid">
          <form className="form" onSubmit={(e) => e.preventDefault()}>
            {field('biz', 'Your business name', { maxLength: 80 })}
            {field('name', 'Customer name', { maxLength: 60 })}
            {field('amount', `Amount due (${visitor.currency})`, { type: 'number', min: 1, inputMode: 'decimal' })}
            {field('phone', 'Their WhatsApp number (optional)', { type: 'tel', maxLength: 15 })}
            {field('upi', visitor.india ? 'Your UPI ID (optional)' : 'Your payment link (optional)', { maxLength: 160 })}
          </form>
          <div className="tool-out">
            <div className="toggle">{['gentle', 'firm'].map((t) => <button type="button" key={t} aria-pressed={tone === t} onClick={() => setTone(t)}>{t === 'gentle' ? 'Gentle' : 'Firm'}</button>)}
</div>
            <label className="tool-lang">Language<select value={lang} onChange={(e) => setLang(e.target.value)}>{LANGS.map(([k, t]) => <option key={k} value={k} lang={k}>{t}</option>)}</select></label>
            <p className="bubble" lang={lang} dir="auto">{message}</p>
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

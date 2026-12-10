// The 3D story: a phone running a trade's morning, in four beats with English and Hindi captions.
import { useEffect, useRef, useState } from 'react';
import { CAMPAIGNS } from '../../shared/campaigns.js';

const SPEED = 5600;

function beatsFor(c) {
  return [
    { time: '9:40 pm', en: c.night[0], hi: c.night[1] },
    { time: '8:00 am', en: 'A new morning. One short list, most urgent first.', hi: 'नई सुबह। एक छोटी सूची, सबसे ज़रूरी काम सबसे ऊपर।' },
    { time: '8:01 am', en: `One tap. The message is already written. ${c.person} presses send.`, hi: 'एक टैप। संदेश पहले से लिखा है। बस भेजना है।' },
    { time: '1:30 pm', en: c.win[0], hi: c.win[1] },
  ];
}

function sceneData(c) {
  const due = c.moves.find((m) => m.kind === 'money' && m.amount);
  const name = c.message[0].match(/^(?:Hi|Hello|Namaste),?\s+([^,]+),/)?.[1] || c.to;
  const sign = c.sign.replace(/\b\w+/g, (w) => w[0] + w.slice(1).toLowerCase());
  const other = c.moves.find((m) => m.kind !== 'money') || c.moves[1];
  return {
    sign,
    moves: c.moves,
    total: due ? due.amount : 0,
    to: name.replace(/ ji$/, ''),
    message: c.message,
    reply: due ? 'Sending it now. Thank you!' : 'Yes, confirmed. See you then.',
    cards: [
      [other.title, other.why, '#3e63dd'],
      ['Message delivered', `To ${c.to}, via WhatsApp`, '#128c4a'],
      [due ? `₹${due.amount.toLocaleString('en-IN')} received` : 'All clear', due ? 'Paid by UPI, straight to you' : 'Every item handled', '#0f8a5f'],
    ],
  };
}

export default function Scene3D({ slug = 'retail' }) {
  const c = CAMPAIGNS[slug];
  const beats = beatsFor(c);
  const box = useRef(null);
  const stage = useRef(null);
  const api = useRef(null);
  const [beat, setBeat] = useState(0);
  const [lang, setLang] = useState('en');
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [playing, setPlaying] = useState(!still);
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!('IntersectionObserver' in window)) { setVisible(true); return undefined; }
    const seen = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '200px' });
    seen.observe(box.current);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || api.current || failed) return undefined;
    let gone = false;
    (async () => {
      try {
        await document.fonts?.ready;
        const { createScene } = await import('./three-scene.js');
        if (gone) return;
        api.current = createScene(stage.current, sceneData(c));
        api.current.setBeat(beat);
      } catch { setFailed(true); }
    })();
    return () => { gone = true; };
  }, [visible]);

  useEffect(() => () => { api.current?.dispose(); api.current = null; }, []);
  useEffect(() => { api.current?.setActive(visible); }, [visible]);
  useEffect(() => { api.current?.setBeat(beat); }, [beat]);
  useEffect(() => {
    if (!playing || !visible) return undefined;
    const next = setTimeout(() => setBeat((b) => (b + 1) % beats.length), SPEED);
    return () => clearTimeout(next);
  }, [beat, playing, visible]);

  const now = beats[beat];
  return (
    <figure ref={box} className={`scene3d${playing && visible ? ' playing' : ''}`}>
      <div className="scene3d-stage" ref={stage}>
        {failed && <p className="scene3d-fallback">3D is not available in this browser.</p>}
        <span className="scene3d-time">{now.time}</span>
        <button type="button" className="scene3d-lang" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}>{lang === 'en' ? 'हिंदी' : 'English'}</button>
      </div>
      <figcaption>
        <p key={`${beat}${lang}`} lang={lang} aria-live={playing ? 'off' : 'polite'}>{now[lang]}</p>
        <div className="scene3d-controls">
          <button type="button" className="play" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Play'}>
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">{playing ? <path d="M4 2h3v12H4zM9 2h3v12H9z" fill="currentColor" /> : <path d="M4 2l10 6-10 6z" fill="currentColor" />}</svg>
          </button>
          {beats.map((b, i) => (
            <button type="button" key={b.time} className={`seg${i < beat ? ' past' : ''}${i === beat ? ' on' : ''}`} onClick={() => { setBeat(i); setPlaying(false); }} aria-label={`Part ${i + 1}: ${b.time}`} aria-current={i === beat}><i style={{ animationDuration: `${SPEED}ms` }} /></button>
          ))}
        </div>
        <small>Rendered live in 3D. The business and its people are invented.</small>
      </figcaption>
    </figure>
  );
}

/** A glossy 3D object, rendered once on this device and shown as an image. */
export function Object3D({ kind, label }) {
  const [src, setSrc] = useState('');
  const ref = useRef(null);
  useEffect(() => {
    let live = true;
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      seen.disconnect();
      import('./three-icons.js').then((m) => { if (live) setSrc(m.renderObject(kind)); }).catch(() => {});
    }, { rootMargin: '300px' });
    seen.observe(ref.current);
    return () => { live = false; seen.disconnect(); };
  }, [kind]);
  return <span ref={ref} className="obj3d">{src && <img src={src} alt={label || ''} width="180" height="180" />}</span>;
}

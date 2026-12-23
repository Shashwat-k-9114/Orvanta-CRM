// The reader's language: one dictionary per language, keyed by the English text.
// English needs no dictionary, and only the chosen language is downloaded.
import { useEffect, useState } from 'react';

export const LANGUAGES = {
  en: { name: 'English', short: 'EN' }, hi: { name: 'हिन्दी', short: 'हिं' }, es: { name: 'Español', short: 'ES' }, ar: { name: 'العربية', short: 'ع', rtl: true },
};
/** Customer messages are written in more languages than the screens. */
export const MESSAGE_LANGUAGES = { ...LANGUAGES, fr: { name: 'Français' }, de: { name: 'Deutsch' }, pt: { name: 'Português' } };
const LOAD = { hi: () => import('./hi.js'), es: () => import('./es.js'), ar: () => import('./ar.js') };
const KEY = 'lang';
const EVENT = 'knightarc-lang';

let lang = 'en';
let words = {};
let patterns = [];

const wanted = () => {
  try { const saved = localStorage.getItem(KEY); if (LANGUAGES[saved]) return saved; } catch { /* private mode */ }
  const own = (typeof navigator !== 'undefined' ? navigator.languages || [navigator.language] : []).map((l) => String(l).slice(0, 2)).find((l) => LANGUAGES[l]);
  return own || 'en';
};

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function use(code, dict) {
  lang = code;
  words = dict;
  // "Collect {0} from {1}" also translates sentences that arrive finished from the server.
  patterns = Object.entries(dict).filter(([k]) => /\{\d\}/.test(k)).sort((a, b) => b[0].length - a[0].length)
    .map(([k, v]) => { const order = [...k.matchAll(/\{(\d)\}/g)].map((m) => m[1]); return { re: new RegExp(`^${k.split(/\{\d\}/).map(escape).join('(.+?)')}$`, 's'), order, v }; });
}

export const getLang = () => lang;
export async function loadLang(code = wanted()) {
  const dict = LOAD[code] ? (await LOAD[code]()).default : {};
  use(code, dict);
  if (typeof document !== 'undefined') { document.documentElement.lang = code; document.documentElement.dir = LANGUAGES[code].rtl ? 'rtl' : 'ltr'; }
  return code;
}
export async function setLang(code) {
  try { localStorage.setItem(KEY, code); } catch { /* private mode */ }
  await loadLang(code);
  window.dispatchEvent(new Event(EVENT));
}

// English plural endings arrive as values ("{0} item{1}"); no other language wants that letter.
const fill = (text, values) => text.replace(/(?<!\{)\{(\w+)\}(?!\})/g, (_, k) => (values[k] === false || (lang !== 'en' && values[k] === 's') ? '' : values[k] ?? ''));
/** Fixed text, keeping the spaces around it. Falls back to English, then tries sentence patterns when asked. */
export function __t(text) {
  if (lang === 'en' || typeof text !== 'string') return text;
  const core = text.trim();
  const hit = words[core];
  return hit === undefined ? text : text.replace(core, () => hit);
}
export const __f = (text, values) => fill(__t(text), values);
/** Text that came from the server already filled in, such as an error or the title of a move. */
export function sentence(text) {
  const direct = __t(text);
  if (direct !== text || lang === 'en' || typeof text !== 'string') return direct;
  for (const { re, order, v } of patterns) {
    const m = text.match(re);
    if (m) return fill(v, Object.fromEntries(order.map((n, i) => [n, __t(m[i + 1])])));
  }
  return text;
}
/** Lower case inside a sentence, except in German, where nouns keep their capital. */
export const lower = (s) => (lang === 'de' ? String(s) : String(s).toLocaleLowerCase(lang));

/** The current language and a translate function; screens using it update when the language changes. */
export function useLang() {
  const [now, set] = useState(lang);
  useEffect(() => {
    const on = () => set(lang);
    on();
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return { lang: now, t: (text, vars) => (vars ? fill(__t(text), vars) : __t(text)), setLang };
}

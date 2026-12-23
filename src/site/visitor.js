// Which country a website visitor is in, so prices, examples and the sign-up form fit them.
// Their own choice wins, then the country the server sees, then the device's time zone.
import { useEffect, useState } from 'react';
import { COUNTRIES, regionOf, setRegionResolver } from '../../shared/region.js';

const KEY = 'orvanta-country';
const EVENT = 'knightarc-country';

function guess() {
  try { const saved = localStorage.getItem(KEY); if (COUNTRIES[saved]) return saved; } catch { /* private mode */ }
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (['Asia/Calcutta', 'Asia/Kolkata'].includes(zone)) return 'IN';
  const match = Object.values(COUNTRIES).find((c) => c.timezone === zone);
  if (match) return match.code;
  const area = String(navigator.language || '').split('-')[1]?.toUpperCase();
  return COUNTRIES[area] ? area : 'US';
}

let country = guess();
let asked = false;
let visitor = regionOf({ region: { country } });

export function setCountry(code, remember = true) {
  if (!COUNTRIES[code]) return;
  country = code;
  visitor = regionOf({ region: { country } });
  if (remember) try { localStorage.setItem(KEY, code); } catch { /* private mode */ }
  window.dispatchEvent(new Event(EVENT));
}

/** The visitor's region. Components using it update when the country changes. */
export function useVisitor() {
  const [now, set] = useState(visitor);
  useEffect(() => {
    const on = () => set(visitor);
    window.addEventListener(EVENT, on);
    on();
    if (!asked) {
      asked = true;
      let saved; try { saved = localStorage.getItem(KEY); } catch { /* private mode */ }
      if (!saved) fetch('/api/public/where').then((r) => r.json()).then((r) => { if (r.country && r.country !== country) setCountry(r.country, false); }).catch(() => {});
    }
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return now;
}
/** Website screens format money for the visitor. The app replaces this with the business's own region. */
export const siteRegion = () => setRegionResolver(() => visitor);

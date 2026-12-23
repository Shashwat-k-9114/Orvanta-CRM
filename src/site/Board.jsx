// The home page is a chessboard, and the knight is the visitor's to move. Every square it lands on
// holds one job from a working morning. Only legal knight moves are offered.
import { useEffect, useMemo, useRef, useState } from 'react';
import { CAMPAIGNS, lower } from '../../shared/campaigns.js';
import { INDUSTRIES } from '../../shared/industries.js';
import { tradeName } from '../../shared/localise.js';
import { sampleText } from '../../shared/region.js';
import { Knight } from './Knight';
import { useVisitor } from './visitor';

const HOPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KEEP = 4; // landed squares that stay lit

const useMedia = (query) => {
  const [on, set] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const f = () => set(m.matches);
    f();
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [query]);
  return on;
};

/** One job from each trade in turn, or only this trade's jobs on its own page. */
function useJobs(slug) {
  const visitor = useVisitor();
  return useMemo(() => {
    const of = (s) => CAMPAIGNS[s].moves.map((m) => ({ title: sampleText(m.title, visitor), why: m.why, trade: tradeName(INDUSTRIES[s], visitor) }));
    if (slug) return of(slug);
    const trades = ['retail', 'clinic', 'agency', 'hotel', 'construction', 'restaurant', 'fitness', 'logistics', 'realestate', 'education', 'automotive', 'travel', 'manufacturing', 'salon', 'events', 'professional', 'nonprofit'].filter((s) => CAMPAIGNS[s]);
    return [0, 1, 2].flatMap((i) => trades.map((s) => of(s)[i]));
  }, [slug, visitor]);
}

export default function Board({ slug, children }) {
  const wide = useMedia('(min-width: 1180px)');
  const phone = useMedia('(max-width: 640px)');
  const still = useMedia('(prefers-reduced-motion: reduce)');
  const cols = phone ? 4 : 8;
  const rows = wide || phone ? 4 : 3;
  // On a wide screen the headline sits on the board itself, over the top-left squares.
  const covered = (c, r) => wide && c < 4 && r < 3;
  const jobs = useJobs(slug);
  const start = phone ? [0, 3] : wide ? [4, 3] : [1, rows - 1];
  const [path, setPath] = useState([{ c: start[0], r: start[1], job: 0 }]);
  const touched = useRef(false);
  useEffect(() => { setPath([{ c: start[0], r: start[1], job: 0 }]); touched.current = false; }, [cols, rows]); // eslint-disable-line react-hooks/exhaustive-deps

  const at = path[path.length - 1];
  const legal = HOPS.map(([dc, dr]) => [at.c + dc, at.r + dr]).filter(([c, r]) => c >= 0 && r >= 0 && c < cols && r < rows && !covered(c, r));
  const move = (c, r) => setPath((p) => [...p, { c, r, job: p[p.length - 1].job + 1 }].slice(-KEEP));
  // Two opening moves show how it works, then the board waits for the visitor.
  useEffect(() => {
    if (still || touched.current || at.job > 1) return undefined;
    const t = setTimeout(() => { const [c, r] = legal.find(([x]) => x > at.c) || legal[0]; move(c, r); }, 1500);
    return () => clearTimeout(t);
  }, [path, still]); // eslint-disable-line react-hooks/exhaustive-deps

  const lit = new Map(path.map((p, i) => [`${p.c},${p.r}`, { ...p, age: path.length - 1 - i }]));
  return (
    <section className={`board${wide ? ' wide' : ''}`} style={{ '--cols': cols, '--rows': rows }}>
      <div className="board-copy">{children}</div>
      <div className="board-squares" role="group" aria-label="A chessboard. Choose a marked square to move the knight and see another job.">
        {Array.from({ length: cols * rows }, (_, i) => {
          const c = i % cols;
          const r = Math.floor(i / cols);
          if (covered(c, r)) return null;
          const on = lit.get(`${c},${r}`);
          const job = on && jobs[on.job % jobs.length];
          const can = !(on && !on.age) && legal.some(([x, y]) => x === c && y === r);
          const shade = (c + r) % 2 ? 'dark' : 'light';
          const place = { gridColumn: c + 1, gridRow: r + 1 };
          const inner = job && <><b>{job.title}</b><small>{slug ? job.why : job.trade}</small></>;
          return can
            ? <button key={i} type="button" className={`sq ${shade} can${on ? ` lit age${on.age}` : ''}`} style={place} aria-label="Move the knight here" onClick={() => { touched.current = true; move(c, r); }}>{inner}</button>
            : <div key={i} className={`sq ${shade}${on ? ` lit age${on.age}` : ''}`} style={place} aria-live={on && !on.age ? 'polite' : undefined}>{inner}</div>;
        })}
        <span className="board-knight" style={{ '--c': at.c, '--r': at.r }}><Knight size="100%" ink="#000" eye="#f2ea54" /></span>
      </div>
      <p className="board-note">{slug ? `Each square is a job from a morning at ${lower(tradeName(INDUSTRIES[slug], useVisitor()))}. Tap a dot to move.` : 'Each square is a job the app found by itself. Tap a dot to move the knight to the next one.'}</p>
    </section>
  );
}

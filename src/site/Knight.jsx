// The knight: Orvanta's mark, and the hero board where it makes the morning's moves.
import { useEffect, useRef, useState } from 'react';

export const KNIGHT_PATH = 'M28 90h48v-7h-4c-1-12-4-20-8-27 7 1 13 4 17 9l6-6c-1-17-12-33-29-38l-3-9-6 8c-8 3-15 9-19 17l-9 14c-2 4 1 8 5 7l6-2 4-5c4 1 9-1 12-4-1 10-6 18-10 26-1 3-2 6-2 10H28z';

export const Knight = ({ size = 40, ink = '#ecebd2', eye = '#14301f', className = '' }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
    <path d={KNIGHT_PATH} fill={ink} />
    <circle cx="45" cy="34" r="2.6" fill={eye} />
  </svg>
);

const FILES = 'abcdefgh';
const at = (sq) => [FILES.indexOf(sq[0]), Number(sq[1]) - 1]; // [file 0-7, rank 0-7]

// Three knight moves, each one of the morning's real jobs. Every hop is a legal L.
const MOVES = [
  { to: 'c3', kind: 'money', title: 'Collect ₹2,450 from Ravi', why: 'Bill 0042, waiting 6 days' },
  { to: 'e4', kind: 'sales', title: 'Follow up with Neha Traders', why: 'Quotation sent 3 days ago, no reply' },
  { to: 'f6', kind: 'stock', title: 'Reorder 3 items running low', why: 'Rice 25 kg, toor dal, ghee' },
];
const START = 'b1';
const HOP_MS = 1500;

/** An 8×8 tournament board. The knight hops through the morning's moves once, then waits; replay on request. */
export function KnightBoard() {
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [step, setStep] = useState(reduce ? MOVES.length : 0);
  const [run, setRun] = useState(0);
  const timers = useRef([]);
  const box = useRef(null);

  // Play once the board is actually on screen (on phones it sits below the headline).
  useEffect(() => {
    if (reduce || !box.current) return undefined;
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setRun((n) => n || 1); seen.disconnect(); } }, { threshold: 0.45 });
    seen.observe(box.current);
    return () => seen.disconnect();
  }, [reduce]);

  useEffect(() => {
    if (reduce || !run) return undefined;
    setStep(0);
    timers.current = MOVES.map((_, i) => setTimeout(() => setStep(i + 1), 500 + i * HOP_MS));
    return () => timers.current.forEach(clearTimeout);
  }, [run, reduce]);

  // The L-shaped route so far: two squares one way, one square the other, square centre to square centre.
  const route = [START, ...MOVES.slice(0, step).map((m) => m.to)].map(at);
  const trail = route.slice(1).map(([x, y], i) => {
    const [px, py] = route[i];
    const long = Math.abs(x - px) === 2;
    const corner = long ? [x, py] : [px, y];
    return `M${px + 0.5} ${7.5 - py}L${corner[0] + 0.5} ${7.5 - corner[1]}L${x + 0.5} ${7.5 - y}`;
  }).join('');

  const square = step ? MOVES[step - 1].to : START;
  const [f, r] = at(square);
  const visited = new Set(MOVES.slice(0, step).map((m) => m.to));
  const next = MOVES[step]?.to;

  return (
    <figure className="kb" ref={box} aria-label="A chessboard. The knight lands on three squares, one for each of this morning's jobs: collect ₹2,450 from Ravi, follow up with Neha Traders, reorder 3 items.">
      <div className="kb-board">
        {Array.from({ length: 64 }, (_, i) => {
          const file = i % 8;
          const rank = 7 - Math.floor(i / 8);
          const name = `${FILES[file]}${rank + 1}`;
          return (
            <span key={name} className={`kb-sq ${(file + rank) % 2 ? 'light' : 'dark'}${visited.has(name) ? ' done' : ''}${name === next ? ' next' : ''}`}>
              {file === 0 && <i className="kb-rank">{rank + 1}</i>}
              {rank === 0 && <i className="kb-file">{FILES[file]}</i>}
            </span>
          );
        })}
        <svg className="kb-trail" viewBox="0 0 8 8" preserveAspectRatio="none" aria-hidden="true"><path d={trail} /></svg>
        <span className="kb-knight" style={{ '--x': f, '--y': 7 - r }}><Knight size="100%" /></span>
      </div>
      <ol className="kb-moves" aria-live="polite">
        {MOVES.map((m, i) => (
          <li key={m.to} className={`kb-move k-${m.kind}${i < step ? ' on' : ''}`}>
            <span className="kb-note">{i + 1}. N{m.to}</span>
            <b>{m.title}</b>
            <small>{m.why}</small>
          </li>
        ))}
      </ol>
      <figcaption>
        {step >= MOVES.length ? <>Three moves, worked out from your own records before you open the shop. <button type="button" className="kb-replay" onClick={() => setRun((n) => n + 1)}>Replay</button></> : 'Working out this morning’s moves…'}
      </figcaption>
    </figure>
  );
}

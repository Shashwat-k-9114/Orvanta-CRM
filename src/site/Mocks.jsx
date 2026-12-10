// Static product views for the feature sections. Sample data, styled exactly like the app.
import { Icon } from './Icons';

export const MockMoves = () => (
  <div className="mock" aria-hidden="true">
    <div className="mock-bar"><b>Today</b><span>3 to do</span></div>
    {[['due', 'Collect ₹2,450 from Ravi', 'Bill waiting 6 days', '₹2,450'], ['sales', 'Follow up with Neha', 'Asked for a bulk price'], ['stock', 'Reorder 4 items', 'Rice, oil, soap, tea']].map(([k, t, w, amt]) => (
      <div key={t} className={`mock-row k-${k}`}><i /><div><b>{t}</b><small>{w}</small></div>{amt ? <em>{amt}</em> : <span />}<div className="mock-acts"><span className="mock-btn wa"><Icon n="chat" size={14} /> WhatsApp</span><span className="mock-btn">Done</span></div></div>
    ))}
  </div>
);

export const MockInvoice = () => (
  <div className="mock mock-doc" aria-hidden="true">
    <div className="mock-doc-head"><div><b>Meera Store</b><small>GSTIN on request</small></div><div><b>Invoice</b><small>INV/26-27/0042</small></div></div>
    {[['Basmati rice 5 kg x 2', '₹1,300'], ['Sunflower oil 1 L x 4', '₹660'], ['Tea 500 g x 2', '₹480']].map(([a, b]) => <div key={a} className="mock-line"><span>{a}</span><span>{b}</span></div>)}
    <div className="mock-line total"><span>Total</span><span>₹2,440</span></div>
    <div className="mock-pay">
      <svg viewBox="0 0 9 9" width="64" height="64" shapeRendering="crispEdges">{Array.from({ length: 81 }, (_, i) => ((i * 7 + (i % 5) * 3) % 4 < 2) && <rect key={i} x={i % 9} y={Math.floor(i / 9)} width="1" height="1" />)}<rect width="3" height="3" /><rect x="6" width="3" height="3" /><rect y="6" width="3" height="3" /></svg>
      <div><b>Scan to pay by UPI</b><small>Paid straight to the shop’s own UPI ID. Sample code.</small></div>
    </div>
  </div>
);

export const MockPipeline = () => (
  <div className="mock" aria-hidden="true">
    <div className="mock-bar"><b>Leads</b><span>₹3.4 lakh open</span></div>
    <div className="mock-board">
      {[['New', [['Neha Gupta', '₹18,000'], ['Arjun Mehta', '₹9,500']]], ['Quoted', [['Sana Khan', '₹1.2 lakh']]], ['Won', [['Priya Nair', '₹42,000']]]].map(([stage, cards]) => (
        <div key={stage}><h5>{stage}<span>{cards.length}</span></h5>{cards.map(([n, v]) => <p key={n}><b>{n}</b><small>{v}</small></p>)}</div>
      ))}
    </div>
  </div>
);

export const MockOps = () => (
  <div className="mock" aria-hidden="true">
    <div className="mock-bar"><b>Stock</b><span>1 below reorder level</span></div>
    {[['Basmati rice 5 kg', 12, false], ['Sunflower oil 1 L', 6, true], ['Tea 500 g', 20, false]].map(([n, q, low]) => <div key={n} className={`mock-stock${low ? ' low' : ''}`}><span>{n}</span>{low && <em>Reorder</em>}<b>{q}</b></div>)}
    <div className="mock-bar sub"><b>Appointments</b><span>Dr Asha</span></div>
    <div className="mock-slots">{[['10:00', 'Imran'], ['10:30', ''], ['11:00', 'Farah'], ['11:30', '']].map(([t, w]) => <span key={t} className={w ? 'on' : ''}><small>{t}</small>{w || 'Free'}</span>)}</div>
  </div>
);

export const MockReports = () => (
  <div className="mock" aria-hidden="true">
    <div className="mock-bar"><b>Reports</b><span>This week</span></div>
    <div className="mock-kpis">{[['Collected', '₹28,400'], ['Still owed', '₹12,950'], ['Won', '₹1.6 lakh']].map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
    <div className="mock-chart">{[42, 58, 36, 74, 51, 66, 88].map((h, i) => <span key={i} style={{ height: `${h}%` }} className={i === 6 ? 'on' : ''} />)}</div>
    <div className="mock-legend"><span>Mon</span><span>Today</span></div>
  </div>
);

/** Small illustrations for the problem cards. */
export function ProblemArt({ kind }) {
  if (kind === 'memory') {
    return (
      <div className="art art-ledger" aria-hidden="true">
        {[['Ravi', '2,450 ?'], ['Neha', 'paid?'], ['Imran', '1,800'], ['Sana', '??']].map(([n, v]) => <p key={n}><span>{n}</span><span>{v}</span></p>)}
      </div>
    );
  }
  if (kind === 'typing') {
    return (
      <div className="art art-chat" aria-hidden="true">
        <p className="in">When should I pay?</p>
        <p className="out">Hi, about your pending amou…</p>
        <small>Draft, never sent</small>
      </div>
    );
  }
  if (kind === 'stock') {
    return (
      <div className="art art-shelf" aria-hidden="true">
        {[['Rice 5 kg', 6], ['Sunflower oil', 0], ['Tea 500 g', 1]].map(([n, q]) => <p key={n} className={q < 2 ? 'low' : ''}><span>{n}</span><b>{q}</b></p>)}
      </div>
    );
  }
  return (
    <div className="art art-clash" aria-hidden="true">
      <p><small>10:30</small><span>Imran</span></p>
      <p className="bad"><small>11:00</small><span>Farah</span><span>Nisha</span></p>
      <p><small>11:30</small><span>Free</span></p>
    </div>
  );
}

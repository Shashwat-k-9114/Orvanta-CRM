// Static product views for the feature sections. Sample data, styled exactly like the app.
import { Icon } from './Icons';
import { sampleText } from '../../shared/region.js';
import { useVisitor } from './visitor';

/** A sample amount in the visitor's currency. */
const useAmounts = () => { const visitor = useVisitor(); return (text) => sampleText(text, visitor); };

export function MockMoves() {
  const $ = useAmounts();
  return (
  <div className="mock" aria-hidden="true">
    <div className="mock-bar"><b>Today</b><span>3 to do</span></div>
    {[['due', 'Collect ₹2,450 from Ravi', 'Bill waiting 6 days', '₹2,450'], ['sales', 'Follow up with Neha', 'Asked for a bulk price'], ['stock', 'Reorder 4 items', 'Rice, oil, soap, tea']].map(([k, t, w, amt]) => (
      <div key={t} className={`mock-row k-${k}`}><i /><div><b>{$(t)}</b><small>{w}</small></div>{amt ? <em>{$(amt)}</em> : <span />}<div className="mock-acts"><span className="mock-btn wa"><Icon n="chat" size={14} /> WhatsApp</span><span className="mock-btn">Done</span></div></div>
    ))}
  </div>
  );
}

export function MockInvoice() {
  const $ = useAmounts();
  const visitor = useVisitor();
  return (
  <div className="mock mock-doc" aria-hidden="true">
    <div className="mock-doc-head"><div><b>Meera Store</b><small>{visitor.taxId} 0000</small></div><div><b>Invoice</b><small>IN/{visitor.india ? '26-27' : '2026'}/0042</small></div></div>
    {[['Basmati rice 5 kg x 2', '₹1,300'], ['Sunflower oil 1 L x 4', '₹660'], ['Tea 500 g x 2', '₹480']].map(([a, b]) => <div key={a} className="mock-line"><span>{a}</span><span>{$(b)}</span></div>)}
    <div className="mock-line total"><span>Total</span><span>{$('₹2,440')}</span></div>
    <div className="mock-pay">
      <svg viewBox="0 0 9 9" width="64" height="64" shapeRendering="crispEdges">{Array.from({ length: 81 }, (_, i) => ((i * 7 + (i % 5) * 3) % 4 < 2) && <rect key={i} x={i % 9} y={Math.floor(i / 9)} width="1" height="1" />)}<rect width="3" height="3" /><rect x="6" width="3" height="3" /><rect y="6" width="3" height="3" /></svg>
      <div><b>Scan to pay{visitor.india ? ' by UPI' : ''}</b><small>Paid straight to the shop’s own account. Sample code.</small></div>
    </div>
  </div>
  );
}

export function MockPipeline() {
  const $ = useAmounts();
  const visitor = useVisitor();
  return (
  <div className="mock" aria-hidden="true">
    <div className="mock-bar"><b>Leads</b><span>{$('₹3.4 lakh')} open</span></div>
    <div className="mock-board">
      {[['New', [['Neha Gupta', '₹18,000'], ['Arjun Mehta', '₹9,500']]], ['Quoted', [['Sana Khan', '₹1.2 lakh']]], ['Won', [['Priya Nair', '₹42,000']]]].map(([stage, cards]) => (
        <div key={stage}><h5>{stage}<span>{cards.length}</span></h5>{cards.map(([n, v]) => <p key={n}><b>{n}</b><small>{$(v)}</small></p>)}</div>
      ))}
    </div>
  </div>
  );
}

export function MockOps() {
  const $ = useAmounts();
  const visitor = useVisitor();
  return (
  <div className="mock" aria-hidden="true">
    <div className="mock-bar"><b>Stock</b><span>1 below reorder level</span></div>
    {[['Basmati rice 5 kg', 12, false], ['Sunflower oil 1 L', 6, true], ['Tea 500 g', 20, false]].map(([n, q, low]) => <div key={n} className={`mock-stock${low ? ' low' : ''}`}><span>{n}</span>{low && <em>Reorder</em>}<b>{q}</b></div>)}
    <div className="mock-bar sub"><b>Appointments</b><span>Dr Asha</span></div>
    <div className="mock-slots">{[['10:00', 'Imran'], ['10:30', ''], ['11:00', 'Farah'], ['11:30', '']].map(([t, w]) => <span key={t} className={w ? 'on' : ''}><small>{t}</small>{w || 'Free'}</span>)}</div>
  </div>
  );
}

// GST returns and Tally export: everything the accountant asks for at month end.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAdmin, inr, download } from './lib';
import { featureBlock } from '../../shared/pricing.js';

const lastMonth = () => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return d.toISOString().slice(0, 7);
};

async function get(path) {
  const res = await fetch(`/api/${path}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not prepare the file');
  return res;
}

export default function Returns() {
  const { org, entitlement, toast } = useAdmin();
  const [month, setMonth] = useState(lastMonth);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState('');
  const gstBlock = featureBlock(entitlement, 'gst');
  const tallyBlock = featureBlock(entitlement, 'tally');

  async function prepare() {
    setBusy('gst');
    try { setData(await (await get(`gst/gstr1?month=${month}`)).json()); } catch (e) { toast(e.message, true); setData(null); }
    setBusy('');
  }
  async function tally() {
    setBusy('tally');
    try {
      const res = await get(`gst/tally?month=${month}`);
      download(`tally-${month}.xml`, await res.text(), 'application/xml');
      toast(`${res.headers.get('x-vouchers') || 0} vouchers exported for Tally`);
    } catch (e) { toast(e.message, true); }
    setBusy('');
  }

  return (
    <>
      <div className="page-head"><h1>GST &amp; Tally</h1></div>
      <div className="toolbar">
        <input type="month" aria-label="Month" value={month} max={new Date().toISOString().slice(0, 7)} onChange={(e) => { setMonth(e.target.value); setData(null); }} />
        <span className="muted">Returns and exports for this month</span>
      </div>
      <div className="cols">
        <section className="card">
          <h2>GSTR-1</h2>
          <p className="muted">Tax invoices and counter bills for the month, in the layout of the GST offline tool: B2B, B2CL, B2CS and the HSN summary. Give these files to your CA, or upload them in the offline tool. Nothing is filed for you.</p>
          {!org.company.gstin ? <p className="notice">Add your GSTIN in <Link to="/app/settings">Settings</Link> first.</p>
            : gstBlock ? <p className="notice">{gstBlock} <Link to="/app/billing">See plans</Link></p>
              : <button className="b primary" disabled={busy === 'gst'} onClick={prepare}>{busy === 'gst' ? 'Preparing…' : `Prepare GSTR-1 for ${month}`}</button>}
          {data && (
            <>
              <dl className="quote">
                <div><dt>B2B (to registered buyers)</dt><dd>{data.summary.b2b.count} · {inr(data.summary.b2b.taxable)}</dd></div>
                <div><dt>B2CL (large inter-state, unregistered)</dt><dd>{data.summary.b2cl.count} · {inr(data.summary.b2cl.taxable)}</dd></div>
                <div><dt>B2CS (other consumer sales)</dt><dd>{inr(data.summary.b2cs.taxable)}</dd></div>
                {data.summary.cdnr && <div><dt>Credit notes to registered buyers (CDNR)</dt><dd>{data.summary.cdnr.count} · −{inr(data.summary.cdnr.taxable)}</dd></div>}
                <div><dt>IGST</dt><dd>{inr(data.summary.tax.igst)}</dd></div>
                <div><dt>CGST</dt><dd>{inr(data.summary.tax.cgst)}</dd></div>
                <div><dt>SGST</dt><dd>{inr(data.summary.tax.sgst)}</dd></div>
                <div className="grand"><dt>Total GST</dt><dd>{inr(data.summary.tax.igst + data.summary.tax.cgst + data.summary.tax.sgst)}</dd></div>
              </dl>
              {data.summary.missingHsn > 0 && <p className="notice">{data.summary.missingHsn} line group{data.summary.missingHsn > 1 ? 's have' : ' has'} no HSN/SAC code. Add codes to your products or invoice lines before filing.</p>}
              {data.skipped.length > 0 && <ul className="notice">{data.skipped.map((s) => <li key={s}>Left out: {s}</li>)}</ul>}
              <p className="actions">{Object.entries(data.files).map(([name, text]) => <button key={name} className="b ghost" onClick={() => download(`gstr1-${month}-${name}`, text)}>{name}</button>)}</p>
            </>
          )}
        </section>
        <section className="card">
          <h2>Tally</h2>
          <p className="muted">Sales vouchers for the month's invoices and bills, with customer ledgers, as one file for Tally's Import Data. Your Tally company needs ledgers named Sales, Output CGST, Output SGST, Output IGST, Round Off and Cash.</p>
          {tallyBlock ? <p className="notice">{tallyBlock} <Link to="/app/billing">See plans</Link></p>
            : <button className="b primary" disabled={busy === 'tally'} onClick={tally}>{busy === 'tally' ? 'Preparing…' : `Download Tally file for ${month}`}</button>}
        </section>
      </div>
    </>
  );
}

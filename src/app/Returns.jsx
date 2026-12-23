// GST returns and Tally export: everything the accountant asks for at month end.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAdmin, useLoad, cash, day, download, region, toCsv, today } from './lib';
import { State } from './ui';
import { addDays } from '../../shared/region.js';
import { featureBlock } from '../../shared/pricing.js';

/** Last month where the business is, as YYYY-MM. */
const lastMonth = () => addDays(`${today().slice(0, 7)}-01`, -1).slice(0, 7);

async function get(path) {
  const res = await fetch(`/api/${path}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not prepare the file');
  return res;
}

function IndiaReturns() {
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
        <input type="month" aria-label="Month" value={month} max={today().slice(0, 7)} onChange={(e) => { setMonth(e.target.value); setData(null); }} />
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
                <div><dt>B2B (to registered buyers)</dt><dd>{data.summary.b2b.count} · {cash(data.summary.b2b.taxable)}</dd></div>
                <div><dt>B2CL (large inter-state, unregistered)</dt><dd>{data.summary.b2cl.count} · {cash(data.summary.b2cl.taxable)}</dd></div>
                <div><dt>B2CS (other consumer sales)</dt><dd>{cash(data.summary.b2cs.taxable)}</dd></div>
                {data.summary.cdnr && <div><dt>Credit notes to registered buyers (CDNR)</dt><dd>{data.summary.cdnr.count} · −{cash(data.summary.cdnr.taxable)}</dd></div>}
                <div><dt>IGST</dt><dd>{cash(data.summary.tax.igst)}</dd></div>
                <div><dt>CGST</dt><dd>{cash(data.summary.tax.cgst)}</dd></div>
                <div><dt>SGST</dt><dd>{cash(data.summary.tax.sgst)}</dd></div>
                <div className="grand"><dt>Total GST</dt><dd>{cash(data.summary.tax.igst + data.summary.tax.cgst + data.summary.tax.sgst)}</dd></div>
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

/** Outside India: the tax collected in a period, by rate, with every document behind it. */
function TaxReport() {
  const month = lastMonth();
  const [range, setRange] = useState({ from: `${month}-01`, to: addDays(`${today().slice(0, 7)}-01`, -1) });
  const { data, loading, error, reload } = useLoad(range.from && range.to ? `gst/summary?from=${range.from}&to=${range.to}` : null);
  const quarter = () => {
    const [y, m] = today().split('-').map(Number);
    const start = Math.floor((m - 1) / 3) * 3 - 3; // first month of the last full quarter, counted from January
    const at = (n) => new Date(Date.UTC(y, n, 1)).toISOString().slice(0, 10);
    setRange({ from: at(start), to: addDays(at(start + 3), -1) });
  };
  const columns = [['date', 'Date'], ['number', 'Number'], ['customer', 'Customer'], ['taxId', region().taxId], ['net', 'Net'], ['tax', region().tax], ['total', 'Total']].map(([name, l]) => ({ name, label: l }));
  return (
    <>
      <div className="page-head"><h1>Tax report</h1>{data?.rows.length > 0 && <button className="b primary" onClick={() => download(`tax-${range.from}-to-${range.to}.csv`, toCsv(data.rows, columns))}>Download for your accountant</button>}</div>
      <div className="toolbar">
        <label className="inline">From<input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></label>
        <label className="inline">To<input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></label>
        <button className="b" onClick={quarter}>Last quarter</button>
      </div>
      <State loading={loading && !data} error={error} onRetry={reload}>
        {data && (
          <section className="card">
            <h2>{region().tax} collected</h2>
            {data.byRate.length ? (
              <dl className="quote">
                {data.byRate.map((r) => <div key={r.rate}><dt>{r.rate}% on {cash(r.taxable)}</dt><dd>{cash(r.tax)}</dd></div>)}
                <div className="grand"><dt>Total on {cash(data.net)}</dt><dd>{cash(data.tax)}</dd></div>
              </dl>
            ) : <p className="muted">No invoices or bills between {day(range.from)} and {day(range.to)}.</p>}
            <p className="muted">Counts issued invoices and counter bills, less credit notes. Cancelled documents and proformas are left out. This helps you fill in a return; it does not file one, and tax on your purchases is not included.</p>
          </section>
        )}
      </State>
    </>
  );
}

export default function Returns() {
  return region().india ? <IndiaReturns /> : <TaxReport />;
}

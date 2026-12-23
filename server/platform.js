// Our own company's console: tenants, subscriptions, revenue and pricing.
// It deliberately never reads a tenant's records.
import { MANAGERS } from '../shared/schema.js';
import { quotePrice, entitlement, DEFAULT_PRICING, PAID_PLANS } from '../shared/pricing.js';
import { gstState, GST_STATES } from '../shared/taxids.js';
import { todayLocal } from '../shared/money.js';
import { countryName, regionOf } from '../shared/region.js';
import { hashPassword, randomToken } from './util.js';
import { json, fail, readJson, now } from './util.js';
import { loadPricing, audit, store } from './store.js';
import { seatHolders } from './auth.js';

async function tenants(db, pricing) {
  const orgs = await db.all('SELECT * FROM orgs WHERE is_platform = 0 ORDER BY created_at DESC');
  const users = await db.all('SELECT org_id, COUNT(*) AS n, MAX(last_login) AS seen FROM users WHERE active = 1 GROUP BY org_id');
  const records = await db.all('SELECT org_id, COUNT(*) AS n FROM records WHERE deleted_at IS NULL GROUP BY org_id');
  const storage = await db.all('SELECT org_id, SUM(size) AS n FROM files GROUP BY org_id');
  const owners = await db.all("SELECT org_id, name, email FROM users WHERE role = 'owner'");
  const by = (rows, id) => rows.find((r) => r.org_id === id);
  return orgs.map((o) => {
    const e = entitlement(o, pricing);
    const price = ['active', 'grace'].includes(e.state) ? quotePrice(pricing, { plan: o.plan, seats: o.seats, cycle: o.cycle, currency: o.currency, extraStorageGb: o.storage_addons }) : null;
    return {
      id: o.id, name: o.name, industry: o.industry, createdAt: o.created_at, suspended: !!o.suspended,
      state: e.state, plan: o.plan, seats: o.seats, cycle: o.cycle, currency: o.currency, trialEnds: o.trial_ends, paidUntil: o.paid_until,
      owner: by(owners, o.id), users: Number(by(users, o.id)?.n || 0), lastSeen: by(users, o.id)?.seen || null,
      records: Number(by(records, o.id)?.n || 0), extraStorageGb: o.storage_addons, storageMb: Math.round(Number(by(storage, o.id)?.n || 0) / 104857.6) / 10,
      mrr: price?.monthly || 0, requested: JSON.parse(o.settings).planRequest || null,
    };
  });
}

export async function platformRoutes(request, env, { user, org }, a, b) {
  if (!org.is_platform || !MANAGERS.includes(user.role)) fail(404, 'Not found');
  const db = env.db;
  const pricing = await loadPricing(db);

  if (a === 'overview' && request.method === 'GET') {
    const list = await tenants(db, pricing);
    const count = (state) => list.filter((t) => t.state === state).length;
    const mrr = (currency) => Math.round(list.filter((t) => t.currency === currency).reduce((s, t) => s + t.mrr, 0));
    return json({
      metrics: {
        tenants: list.length, paying: count('active') + count('grace'), trials: count('trial'), expired: count('expired'), lapsed: count('lapsed'),
        mrrInr: mrr('inr'), arrInr: mrr('inr') * 12, mrrUsd: mrr('usd'),
        conversion: list.length ? Math.round((count('active') / list.length) * 100) : 0,
      },
      storage: await storageStatus(db, env),
      byIndustry: Object.entries(list.reduce((m, t) => ({ ...m, [t.industry]: (m[t.industry] || 0) + 1 }), {})).sort((x, y) => y[1] - x[1]),
      tenants: list,
    });
  }

  if (a === 'storage' && b === 'move' && request.method === 'POST') {
    const out = await env.files.moveToR2(25);
    if (!out.configured) fail(400, 'R2 is not set up yet. Add the R2_* environment variables in Vercel.');
    await audit(db, org.id, user, 'update', 'storage', null, `Moved ${out.moved} files to R2, ${out.left} left`);
    return json(out);
  }

  if (a === 'tenants' && b && request.method === 'PUT') {
    const target = await db.one('SELECT * FROM orgs WHERE id = ? AND is_platform = 0', b);
    if (!target) fail(404, 'Not found');
    const body = await readJson(request, 3000);
    const date = (v) => (v === '' || v === null ? null : /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : fail(400, 'Dates must be YYYY-MM-DD'));
    // No email service yet, so this is how a locked-out owner gets back in. Verify who is asking first.
    if (body.resetOwner) {
      const owner = await db.one("SELECT * FROM users WHERE org_id = ? AND role = 'owner' AND active = 1 ORDER BY created_at LIMIT 1", b);
      if (!owner) fail(404, 'No active owner');
      const temporary = randomToken(8);
      await db.run('UPDATE users SET pass = ?, mfa = NULL WHERE id = ?', await hashPassword(temporary), owner.id);
      await db.run('DELETE FROM sessions WHERE user_id = ?', owner.id);
      await audit(db, org.id, user, 'update', 'tenant', b, `Reset password for ${owner.email}`);
      await audit(db, b, { name: 'Platform support' }, 'update', 'users', owner.id, 'Owner password reset');
      return json({ email: owner.email, temporary });
    }
    const next = { ...target, settings: JSON.parse(target.settings) };
    if (body.plan !== undefined) next.plan = PAID_PLANS.includes(body.plan) && pricing.plans[body.plan] ? body.plan : fail(400, 'Unknown plan');
    if (body.seats !== undefined) next.seats = Math.min(1000, Math.max(1, Math.floor(Number(body.seats)) || 1));
    if (pricing.plans[next.plan] && next.seats > pricing.plans[next.plan].maxUsers) fail(400, `${pricing.plans[next.plan].name} allows up to ${pricing.plans[next.plan].maxUsers} users. Choose a bigger plan.`);
    const extra = body.extraStorageGb ?? body.storageAddons;
    if (extra !== undefined) next.storage_addons = Math.min(100000, Math.max(0, Math.floor(Number(extra)) || 0)); // extra GB beyond the plan
    if (body.cycle !== undefined) next.cycle = body.cycle === 'monthly' ? 'monthly' : 'annual';
    if (body.currency !== undefined) next.currency = body.currency === 'usd' ? 'usd' : 'inr';
    if (body.trialEnds !== undefined) next.trial_ends = date(body.trialEnds);
    if (body.paidUntil !== undefined) { next.paid_until = date(body.paidUntil); delete next.settings.planRequest; }
    if (body.suspended !== undefined) next.suspended = body.suspended ? 1 : 0;
    await db.run('UPDATE orgs SET plan = ?, seats = ?, storage_addons = ?, cycle = ?, currency = ?, trial_ends = ?, paid_until = ?, suspended = ?, settings = ? WHERE id = ?',
      next.plan, next.seats, next.storage_addons, next.cycle, next.currency, next.trial_ends, next.paid_until, next.suspended, JSON.stringify(next.settings), b);
    await audit(db, org.id, user, 'update', 'tenant', b, `${target.name}: ${JSON.stringify(body)}`);
    await audit(db, b, { name: 'Platform support' }, 'update', 'subscription', b, 'Subscription changed');
    // Fewer seats than active users: sign out the newest extra accounts now, not only at their next login.
    const keep = await seatHolders(db, { ...next, settings: JSON.stringify(next.settings) });
    const over = (await db.all('SELECT id FROM users WHERE org_id = ? AND active = 1', b)).filter((u) => !keep.has(u.id));
    for (const u of over) await db.run('DELETE FROM sessions WHERE user_id = ?', u.id);
    // A new paid period gets an invoice in our own books, with GST once we are registered.
    let invoice = null;
    const renewed = next.paid_until && (!target.paid_until || next.paid_until > target.paid_until) && body.invoice !== false;
    if (renewed && PAID_PLANS.includes(next.plan)) invoice = await subscriptionInvoice(db, org, user, pricing, target, next);
    return json({ ok: true, at: now(), today: todayLocal(), invoice });
  }

  if (a === 'pricing') {
    if (request.method === 'GET') return json({ data: pricing, defaults: DEFAULT_PRICING });
    if (request.method === 'PUT') {
      if (user.role !== 'owner') fail(403, 'Only the owner can change prices');
      const { data } = await readJson(request, 20000);
      const positive = (v) => Number.isFinite(v) && v >= 0;
      if (!data?.plans || !(data.trialDays >= 1 && data.trialDays <= 60) || !(data.monthlyUplift >= 1) || !positive(data.graceDays ?? 0)) fail(400, 'Check the trial, grace and monthly values (trial: 1 to 60 days)');
      if (!(data.gstRate >= 0 && data.gstRate <= 40)) fail(400, 'GST rate must be between 0 and 40');
      if (!data.storage || !positive(data.storage.inr) || !positive(data.storage.usd)) fail(400, 'Set the extra storage price');
      for (const p of Object.values(data.plans)) if (![p.inr, p.usd, p.maxUsers, p.recordsPerUser, p.storageGbPerUser].every(positive) || !(p.inr > 0)) fail(400, 'Every plan needs a price above zero and numbers for users, records and storage');
      for (const c of Object.values(data.coupons || {})) if (!(c.pct > 0 && c.pct <= 100)) fail(400, 'Coupon discounts must be 1 to 100');
      for (const v of data.volume || []) if (!(positive(v.from) && v.pct >= 0 && v.pct < 100)) fail(400, 'Check the volume discounts');
      await db.run("INSERT INTO settings (key, data) VALUES ('pricing', ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data", JSON.stringify(data));
      await audit(db, org.id, user, 'update', 'pricing', null, 'Pricing changed');
      return json({ ok: true });
    }
  }
  return fail(404, 'Not found');
}

const addDay = (date) => new Date(Date.parse(`${date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

/** Raises our invoice for a tenant's new paid period, in our own Invoices, and returns its number. */
export async function subscriptionInvoice(db, us, user, pricing, before, after) {
  const api = store(db, us);
  const ours = JSON.parse(us.settings).company || {};
  const theirs = (typeof after.settings === 'string' ? JSON.parse(after.settings) : after.settings).company || {};
  const sellerState = gstState(ours.gstin) || ours.state || '';
  const buyerState = gstState(theirs.gstin) || theirs.state || '';
  const q = quotePrice(pricing, { plan: after.plan, seats: after.seats, cycle: after.cycle, currency: after.currency, extraStorageGb: after.storage_addons, gst: { registered: !!ours.gstin, sellerState, buyerState } });
  const owner = await db.one("SELECT name, email FROM users WHERE org_id = ? AND role = 'owner' ORDER BY created_at LIMIT 1", after.id);
  let customer = (await api.list('customers')).find((c) => c.tenantId === after.id);
  if (!customer) {
    customer = await api.create('customers', { name: theirs.legalName || after.name, email: owner?.email || '', phone: theirs.phone || '', gstin: regionOf(after.settings).india ? theirs.gstin || '' : '', notes: `KnightArc account ${after.id}${regionOf(after.settings).india ? '' : `. ${countryName(regionOf(after.settings).country)}${theirs.gstin ? `, tax ID ${theirs.gstin}` : ''}`}`, tenantId: after.id }, user);
  }
  const start = before.paid_until && before.paid_until >= todayLocal() ? addDay(before.paid_until) : todayLocal();
  const plan = pricing.plans[after.plan];
  const items = [{ desc: `${plan.name} plan, ${q.users} user${q.users > 1 ? 's' : ''} × ${q.months} month${q.months > 1 ? 's' : ''}, ${start} to ${after.paid_until}`, qty: q.users, price: Math.round((q.seatsAmount / q.users) * 100) / 100 }];
  if (q.extraGb) items.push({ desc: `Extra storage, ${q.extraGb} GB × ${q.months} month${q.months > 1 ? 's' : ''}`, qty: q.extraGb, price: Math.round(q.storageRate * q.months * 100) / 100 });
  const invoice = await api.create('invoices', {
    docType: ours.gstin ? 'tax-invoice' : 'invoice', customerId: customer.id, date: todayLocal(), dueDate: todayLocal(), status: 'paid', items,
    discount: 0, discountType: 'amount', gstRate: q.rate, supplyType: q.supplyType,
    notes: [`Software subscription (SAC 9983). Place of supply: ${GST_STATES[buyerState || sellerState] || 'India'}.`,
      ours.gstin ? '' : 'Supplier not registered under GST; no GST charged.', after.currency === 'usd' ? 'Export of services; zero-rated.' : ''].filter(Boolean).join(' '),
  }, user);
  return invoice.number;
}

/** Where uploaded files live: how many are in R2 and how many still sit in the database. */
async function storageStatus(db, env) {
  const rows = await db.all("SELECT CASE WHEN location = 'r2' THEN 'r2' ELSE 'db' END AS place, COUNT(*) AS n, COALESCE(SUM(size), 0) AS bytes FROM files GROUP BY 1");
  const of = (p) => rows.find((r) => r.place === p) || { n: 0, bytes: 0 };
  return { r2: !!env.files?.inR2, inR2: Number(of('r2').n), inDb: Number(of('db').n), dbMb: Math.round(Number(of('db').bytes) / 104857.6) / 10, r2Mb: Math.round(Number(of('r2').bytes) / 104857.6) / 10 };
}

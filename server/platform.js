// Our own company's console: tenants, subscriptions, revenue and pricing.
// It deliberately never reads a tenant's records.
import { MANAGERS } from '../shared/schema.js';
import { quotePrice, entitlement, DEFAULT_PRICING } from '../shared/pricing.js';
import { todayIST } from '../shared/money.js';
import { hashPassword, randomToken } from './util.js';
import { json, fail, readJson, now } from './util.js';
import { loadPricing, audit } from './store.js';

async function tenants(db, pricing) {
  const orgs = await db.all('SELECT * FROM orgs WHERE is_platform = 0 ORDER BY created_at DESC');
  const users = await db.all('SELECT org_id, COUNT(*) AS n, MAX(last_login) AS seen FROM users WHERE active = 1 GROUP BY org_id');
  const records = await db.all('SELECT org_id, COUNT(*) AS n FROM records WHERE deleted_at IS NULL GROUP BY org_id');
  const storage = await db.all('SELECT org_id, SUM(size) AS n FROM files GROUP BY org_id');
  const owners = await db.all("SELECT org_id, name, email FROM users WHERE role = 'owner'");
  const by = (rows, id) => rows.find((r) => r.org_id === id);
  return orgs.map((o) => {
    const e = entitlement(o, pricing);
    const price = e.state === 'active' ? quotePrice(pricing, { plan: o.plan, seats: o.seats, cycle: o.cycle, currency: o.currency, storageAddons: o.storage_addons }) : null;
    return {
      id: o.id, name: o.name, industry: o.industry, createdAt: o.created_at, suspended: !!o.suspended,
      state: e.state, plan: o.plan, seats: o.seats, cycle: o.cycle, currency: o.currency, trialEnds: o.trial_ends, paidUntil: o.paid_until,
      owner: by(owners, o.id), users: Number(by(users, o.id)?.n || 0), lastSeen: by(users, o.id)?.seen || null,
      records: Number(by(records, o.id)?.n || 0), storageMb: Math.round(Number(by(storage, o.id)?.n || 0) / 104857.6) / 10,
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
        tenants: list.length, paying: count('active'), trials: count('trial'), free: count('free'), lapsed: count('lapsed'),
        mrrInr: mrr('inr'), arrInr: mrr('inr') * 12, mrrUsd: mrr('usd'),
        conversion: list.length ? Math.round((count('active') / list.length) * 100) : 0,
      },
      byIndustry: Object.entries(list.reduce((m, t) => ({ ...m, [t.industry]: (m[t.industry] || 0) + 1 }), {})).sort((x, y) => y[1] - x[1]),
      tenants: list,
    });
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
      await db.run('UPDATE users SET pass = ? WHERE id = ?', await hashPassword(temporary), owner.id);
      await db.run('DELETE FROM sessions WHERE user_id = ?', owner.id);
      await audit(db, org.id, user, 'update', 'tenant', b, `Reset password for ${owner.email}`);
      await audit(db, b, { name: 'Platform support' }, 'update', 'users', owner.id, 'Owner password reset');
      return json({ email: owner.email, temporary });
    }
    const next = { ...target, settings: JSON.parse(target.settings) };
    if (body.plan !== undefined) next.plan = pricing.plans[body.plan] ? body.plan : fail(400, 'Unknown plan');
    if (body.seats !== undefined) next.seats = Math.min(1000, Math.max(1, Math.floor(Number(body.seats)) || 1));
    if (body.storageAddons !== undefined) next.storage_addons = Math.max(0, Math.floor(Number(body.storageAddons)) || 0);
    if (body.cycle !== undefined) next.cycle = body.cycle === 'monthly' ? 'monthly' : 'annual';
    if (body.currency !== undefined) next.currency = body.currency === 'usd' ? 'usd' : 'inr';
    if (body.trialEnds !== undefined) next.trial_ends = date(body.trialEnds);
    if (body.paidUntil !== undefined) { next.paid_until = date(body.paidUntil); delete next.settings.planRequest; }
    if (body.suspended !== undefined) next.suspended = body.suspended ? 1 : 0;
    await db.run('UPDATE orgs SET plan = ?, seats = ?, storage_addons = ?, cycle = ?, currency = ?, trial_ends = ?, paid_until = ?, suspended = ?, settings = ? WHERE id = ?',
      next.plan, next.seats, next.storage_addons, next.cycle, next.currency, next.trial_ends, next.paid_until, next.suspended, JSON.stringify(next.settings), b);
    await audit(db, org.id, user, 'update', 'tenant', b, `${target.name}: ${JSON.stringify(body)}`);
    await audit(db, b, { name: 'Platform support' }, 'update', 'subscription', b, 'Subscription changed');
    return json({ ok: true, at: now(), today: todayIST() });
  }

  if (a === 'pricing') {
    if (request.method === 'GET') return json({ data: pricing, defaults: DEFAULT_PRICING });
    if (request.method === 'PUT') {
      if (user.role !== 'owner') fail(403, 'Only the owner can change prices');
      const { data } = await readJson(request, 20000);
      const positive = (v) => Number.isFinite(v) && v >= 0;
      if (!data?.plans || !positive(data.taxPct) || !positive(data.trialDays) || !(data.monthlyUplift >= 1)) fail(400, 'Check the tax, trial and uplift values');
      for (const p of Object.values(data.plans)) if (![p.inr, p.usd, p.maxUsers, p.records, p.storageMb].every(positive)) fail(400, 'Plan values must be numbers');
      if (data.plans.free.inr !== 0 || data.plans.free.usd !== 0) fail(400, 'The Free plan must stay free');
      for (const c of Object.values(data.coupons || {})) if (!(c.pct > 0 && c.pct <= 100)) fail(400, 'Coupon discounts must be 1 to 100');
      for (const v of data.volume || []) if (!(positive(v.from) && v.pct >= 0 && v.pct < 100)) fail(400, 'Check the volume discounts');
      await db.run("INSERT INTO settings (key, data) VALUES ('pricing', ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data", JSON.stringify(data));
      await audit(db, org.id, user, 'update', 'pricing', null, 'Pricing changed');
      return json({ ok: true });
    }
  }
  return fail(404, 'Not found');
}

// All record access goes through store(db, org), so every query is scoped to one organisation.
import { buildSchema } from '../shared/schema.js';
import { stockOn } from '../shared/specialist.js';
import { DEFAULT_PRICING, entitlement, READ_ONLY_MESSAGE } from '../shared/pricing.js';
import { computeTotals, fyLabel } from '../shared/money.js';
import { regionOf } from '../shared/region.js';
import { now, uid, fail } from './util.js';

export async function loadPricing(db) {
  const row = db && await db.one("SELECT data FROM settings WHERE key = 'pricing'");
  const over = row ? JSON.parse(row.data) : {};
  // Only known keys are taken from saved prices, so prices saved before a change of model cannot break it.
  const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj?.[k] !== undefined).map((k) => [k, obj[k]]));
  const plans = Object.fromEntries(Object.entries(DEFAULT_PRICING.plans).map(([k, p]) => [k, { ...p, ...pick(over.plans?.[k], ['name', 'inr', 'usd', 'maxUsers', 'recordsPerUser', 'storageGbPerUser', 'blurb', 'popular']) }]));
  const storage = over.storage && Number.isFinite(over.storage.inr) ? over.storage : DEFAULT_PRICING.storage;
  const trial = over.trial?.plan && plans[over.trial.plan] ? { ...DEFAULT_PRICING.trial, ...over.trial } : DEFAULT_PRICING.trial;
  return { ...DEFAULT_PRICING, ...pick(over, ['gstRate', 'trialDays', 'graceDays', 'monthlyUplift', 'volume', 'coupons']), plans, storage, trial };
}

const toRecord = (row) => ({ ...JSON.parse(row.data), id: row.id, createdAt: row.created_at, updatedAt: row.updated_at, ...(row.share_token && { shareToken: row.share_token }) });

export const audit = (db, orgId, user, action, type, id, summary) =>
  db.run('INSERT INTO audit (org_id, at, user_name, action, type, record_id, summary) VALUES (?,?,?,?,?,?,?)',
    orgId, now(), user?.name || 'website', action, type || null, id || null, String(summary || '').slice(0, 200));

const minutes = (v) => { const [h, m] = String(v).split(':').map(Number); return h * 60 + m; };

export function store(db, org) {
  const schema = buildSchema(org.industry, { stock: stockOn(org.industry, org.settings), region: regionOf(org.settings) });

  const list = async (type) => (await db.all('SELECT * FROM records WHERE org_id = ? AND type = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 5000', org.id, type)).map(toRecord);
  const get = async (type, id) => {
    const row = await db.one('SELECT * FROM records WHERE org_id = ? AND type = ? AND id = ? AND deleted_at IS NULL', org.id, type, id);
    return row ? toRecord(row) : null;
  };

  const derive = (type, data) => {
    if (type === 'recipes') {
      const batch = (data.ingredients || []).reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.cost) || 0), 0);
      const portionCost = Math.round((batch / Math.max(1, Number(data.portions) || 1)) * 100) / 100;
      return { ...data, portionCost, foodCostPct: Number(data.menuPrice) > 0 ? Math.round((portionCost / Number(data.menuPrice)) * 1000) / 10 : null };
    }
    if (type === 'trips') {
      const cost = ['diesel', 'toll', 'driverAdvance', 'otherCost'].reduce((s, k) => s + (Number(data[k]) || 0), 0);
      return Number(data.freight) > 0 ? { ...data, profit: Math.round((Number(data.freight) - cost) * 100) / 100 } : data;
    }
    if (type === 'boq' || type === 'labour') {
      const rows = data.lines || data.crew || [];
      const total = rows.reduce((s, r) => s + (Number(r.qty ?? r.count) || 0) * (Number(r.rate ?? r.wage) || 0), 0);
      return { ...data, [type === 'boq' ? 'total' : 'cost']: Math.round(total * 100) / 100 };
    }
    if (type === 'expenseclaims') {
      const worked = (Number(data.km) || 0) * (Number(data.ratePerKm) || 0) + (Number(data.allowance) || 0) + (Number(data.other) || 0);
      return worked ? { ...data, amount: Math.round(worked * 100) / 100 } : data;
    }
    if (type === 'onlineorders' && Number(data.amount) > 0 && data.commissionPct !== undefined && data.commissionPct !== '' && !(Number(data.payout) > 0)) {
      return { ...data, payout: Math.round(Number(data.amount) * (1 - Number(data.commissionPct) / 100) * 100) / 100 };
    }
    if (type !== 'quotations' && type !== 'invoices') return data;
    const totals = computeTotals(data);
    return { ...data, total: totals.total, totals };
  };

  async function checkRefs(type, data) {
    for (const f of schema[type].fields) {
      if (f.type === 'ref' && data[f.name] && !(await get(f.to, data[f.name]))) fail(400, `${f.label} no longer exists`);
    }
  }

  /** Refuses double bookings of the same doctor, table, room, stylist or trainer. */
  async function checkClash(type, data, selfId) {
    const rule = schema[type].clash;
    if (!rule || ['cancelled', 'no-show'].includes(data.status) || data.walkIn) return;
    const key = String(data[rule.by] || '').trim().toLowerCase();
    if (rule.endDate && data[rule.endDate] <= data[rule.date]) fail(400, 'The end date must be after the start date');
    if (rule.start && minutes(data[rule.end]) <= minutes(data[rule.start])) fail(400, 'The end time must be after the start time');
    for (const other of await list(type)) {
      if (other.id === selfId || other.walkIn || ['cancelled', 'no-show'].includes(other.status) || String(other[rule.by] || '').trim().toLowerCase() !== key) continue;
      const overlap = rule.endDate
        ? data[rule.date] < other[rule.endDate] && other[rule.date] < data[rule.endDate]
        : data[rule.date] === other[rule.date] && minutes(data[rule.start]) < minutes(other[rule.end]) && minutes(other[rule.start]) < minutes(data[rule.end]);
      if (overlap) fail(409, `${data[rule.by]} is already booked then`);
    }
  }

  async function nextNumber(prefix) {
    const name = `${prefix}/${fyLabel()}`;
    const row = await db.one('INSERT INTO counters (org_id, name, value) VALUES (?, ?, 1) ON CONFLICT(org_id, name) DO UPDATE SET value = counters.value + 1 RETURNING value', org.id, name);
    return `${name}/${String(row.value).padStart(4, '0')}`;
  }

  async function adjustStock(move, sign) {
    const product = move.productId && await get('products', move.productId);
    if (!product) return;
    const delta = sign * (move.direction === 'out' ? -1 : 1) * (Number(move.qty) || 0);
    const next = (Number(product.stock) || 0) + delta;
    if (next < 0) fail(409, `Only ${product.stock || 0} of ${product.name} in stock`);
    await write(product.id, { ...product, stock: next });
  }

  async function write(id, record) {
    const { id: _id, createdAt, updatedAt, shareToken, ...data } = record;
    const at = now();
    await db.run('UPDATE records SET data = ?, updated_at = ? WHERE org_id = ? AND id = ?', JSON.stringify(data), at, org.id, id);
    return { ...data, id, createdAt, updatedAt: at, ...(shareToken && { shareToken }) };
  }

  async function create(type, data, user) {
    const def = schema[type];
    const pricing = await loadPricing(db);
    const allowed = entitlement(org, pricing);
    // Website enquiries still arrive after a trial ends, so a returning customer is never lost.
    if (allowed.readOnly && !(type === 'leads' && !user)) fail(402, READ_ONLY_MESSAGE);
    const { n } = await db.one('SELECT COUNT(*) AS n FROM records WHERE org_id = ? AND deleted_at IS NULL', org.id);
    if (Number(n) >= allowed.records && !['activities', 'leads'].includes(type)) fail(402, 'Your plan’s record limit is reached. Add users or move to a bigger plan to add more.');
    await checkRefs(type, data);
    await checkClash(type, data);
    if (type === 'stockmoves') await adjustStock(data, 1);
    if (type === 'creditnotes' && data.restock) for (const l of data.items || []) await adjustStock({ productId: l.productId, direction: 'in', qty: l.qty }, 1);
    const id = uid();
    const at = now();
    const full = derive(type, { ...data });
    if (def.number) full.number = await nextNumber(def.number);
    await db.run('INSERT INTO records (id, org_id, type, data, created_at, updated_at, created_by) VALUES (?,?,?,?,?,?,?)', id, org.id, type, JSON.stringify(full), at, at, user?.id || null);
    await audit(db, org.id, user, 'create', type, id, full.number || full[def.title]);
    return { ...full, id, createdAt: at, updatedAt: at };
  }

  const writable = async () => { if (entitlement(org, await loadPricing(db)).readOnly) fail(402, READ_ONLY_MESSAGE); };

  async function update(type, id, patch, user, action = 'update') {
    await writable();
    const current = await get(type, id);
    if (!current) fail(404, 'Not found');
    await checkRefs(type, patch);
    const merged = derive(type, { ...current, ...patch });
    await checkClash(type, merged, id);
    if (type === 'stockmoves') { await adjustStock(current, -1); await adjustStock(merged, 1); }
    const saved = await write(id, merged);
    await audit(db, org.id, user, action, type, id, saved.number || saved[schema[type].title]);
    return saved;
  }

  async function remove(type, id, user) {
    await writable();
    const current = await get(type, id);
    if (!current) fail(404, 'Not found');
    if (type === 'stockmoves') await adjustStock(current, -1);
    await db.run('UPDATE records SET deleted_at = ?, share_token = NULL WHERE org_id = ? AND id = ?', now(), org.id, id);
    await audit(db, org.id, user, 'delete', type, id, current.number || current[schema[type].title]);
  }

  const setShare = (id, token) => db.run('UPDATE records SET share_token = ? WHERE org_id = ? AND id = ?', token, org.id, id);

  return { org, schema, list, get, create, update, remove, setShare };
}

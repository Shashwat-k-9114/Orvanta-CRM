// Plans and the price calculator. The platform console can override any of this without a deploy.
export const DEFAULT_PRICING = {
  taxPct: 0, // set to 18 in the console once you are GST registered
  trialDays: 14,
  monthlyUplift: 1.25, // month-to-month costs 25% more than the annual rate
  plans: {
    free: { name: 'Free', inr: 0, usd: 0, maxUsers: 2, records: 500, storageMb: 100, features: [], blurb: 'For getting organised' },
    starter: { name: 'Starter', inr: 499, usd: 7, maxUsers: 10, records: 20000, storageMb: 1024, features: ['export'], blurb: 'For small teams' },
    growth: { name: 'Growth', inr: 899, usd: 14, maxUsers: 100, records: 200000, storageMb: 5120, features: ['export', 'audit'], blurb: 'For growing businesses', popular: true },
    business: { name: 'Business', inr: 1699, usd: 26, maxUsers: 1000, records: 2000000, storageMb: 20480, features: ['export', 'audit', 'branding'], blurb: 'For multi-team operations' },
  },
  volume: [{ from: 50, pct: 20 }, { from: 25, pct: 15 }, { from: 10, pct: 8 }], // seat discounts, largest first
  addons: { storage: { name: 'Extra 5 GB storage', inr: 249, usd: 4, storageMb: 5120 } },
  coupons: {}, // CODE: { pct: 20, until: '2027-01-31' }
};

export const FEATURE_LABELS = { export: 'CSV export', audit: 'Activity audit log', branding: 'Your logo and colours (white label)' };

/** `cycle` is "annual" or "monthly"; amounts returned are per billing period. */
export function quotePrice(pricing, { plan = 'growth', seats = 5, cycle = 'annual', currency = 'inr', storageAddons = 0, coupon = '', today = new Date().toISOString().slice(0, 10) } = {}) {
  const p = pricing.plans[plan] || pricing.plans.free;
  const users = Math.min(Math.max(1, Math.floor(Number(seats) || 1)), p.maxUsers);
  const unit = p[currency] * (cycle === 'monthly' ? pricing.monthlyUplift : 1);
  const months = cycle === 'annual' ? 12 : 1;
  const list = unit * users * months;
  const volumePct = pricing.volume.find((v) => users >= v.from)?.pct || 0;
  const addons = plan === 'free' ? 0 : Math.max(0, Math.floor(storageAddons)) * pricing.addons.storage[currency] * months;
  const code = pricing.coupons?.[String(coupon).trim().toUpperCase()];
  const couponPct = code && (!code.until || code.until >= today) ? code.pct : 0;
  const afterVolume = list * (1 - volumePct / 100);
  const subtotal = Math.round((afterVolume * (1 - couponPct / 100) + addons) * 100) / 100;
  const tax = currency === 'inr' ? Math.round(subtotal * pricing.taxPct) / 100 : 0;
  return {
    users, months, list: Math.round(list), volumePct, couponPct, addons, subtotal, tax,
    total: Math.round((subtotal + tax) * 100) / 100,
    perUserMonth: users ? Math.round(((subtotal - addons) / users / months) * 100) / 100 : 0,
    monthly: Math.round((subtotal / months) * 100) / 100,
  };
}

export const money = (v, currency = 'inr') => (currency === 'inr' ? '₹' : '$') + Number(v).toLocaleString(currency === 'inr' ? 'en-IN' : 'en-US', { maximumFractionDigits: 0 });

/** What an organisation is entitled to right now: paid plan, then trial, then Free. */
export function entitlement(org, pricing, today = new Date().toISOString().slice(0, 10)) {
  let plan = 'free';
  let state = 'free';
  if (org.is_platform) { plan = 'business'; state = 'internal'; }
  else if (org.paid_until && org.paid_until >= today) { plan = org.plan; state = 'active'; }
  else if (org.trial_ends && org.trial_ends >= today) { plan = 'growth'; state = 'trial'; }
  else if (org.paid_until) state = 'lapsed';
  const p = pricing.plans[plan] || pricing.plans.free;
  const seats = org.is_platform ? p.maxUsers : state === 'active' ? org.seats : p.maxUsers === 2 ? 2 : 10;
  return {
    plan, state, planName: p.name, seats, records: p.records,
    storageMb: p.storageMb + (state === 'active' ? org.storage_addons * pricing.addons.storage.storageMb : 0),
    features: p.features,
  };
}

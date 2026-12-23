// Plans and the price calculator. The platform console can override any of this without a deploy.
// Model: a free trial, then a price per user per month plus storage. No free plan.
// GST: 18% on subscriptions once our own GSTIN is entered in our company settings.
// CGST + SGST when the customer is in our state, IGST otherwise; USD (export) invoices are zero-rated.

export const DEFAULT_PRICING = {
  gstRate: 18,
  trialDays: 14,
  trial: { plan: 'growth', seats: 5, storageGb: 2, records: 5000 },
  graceDays: 7, // after a paid period ends, full access continues this long while the renewal is sorted out
  monthlyUplift: 1.25, // month-to-month costs 25% more than the annual rate
  plans: {
    starter: { name: 'Starter', inr: 499, usd: 9, maxUsers: 10, recordsPerUser: 5000, storageGbPerUser: 2, features: ['export', 'gst', 'twofactor'], blurb: 'For small teams' },
    growth: { name: 'Growth', inr: 899, usd: 19, maxUsers: 100, recordsPerUser: 20000, storageGbPerUser: 5, features: ['export', 'gst', 'twofactor', 'audit', 'tally', 'reminders'], blurb: 'For growing businesses', popular: true },
    business: { name: 'Business', inr: 1699, usd: 39, maxUsers: 1000, recordsPerUser: 100000, storageGbPerUser: 10, features: ['export', 'gst', 'twofactor', 'audit', 'tally', 'reminders', 'branding'], blurb: 'For multi-team operations' },
  },
  volume: [{ from: 50, pct: 20 }, { from: 25, pct: 15 }, { from: 10, pct: 8 }], // seat discounts, largest first
  storage: { inr: 20, usd: 0.25 }, // extra storage, per GB per month, beyond what the plan includes
  coupons: {}, // CODE: { pct: 20, until: '2027-01-31' }
};

export const FEATURE_LABELS = {
  export: 'CSV export and full backup', gst: 'Tax report for your accountant (GSTR-1 in India)', twofactor: 'Two-step sign-in',
  audit: 'Activity audit log', tally: 'Tally export (India)', reminders: 'Morning email of the day’s moves',
  branding: 'Your logo and colours (white label)',
};

/** A server-side gate for a plan feature. Returns the message to show, or '' when allowed. */
export function featureBlock(ent, feature) {
  if (ent.features.includes(feature)) return '';
  const first = Object.values(DEFAULT_PRICING.plans).find((p) => p.features.includes(feature));
  return `${FEATURE_LABELS[feature] || feature} is part of the ${first?.name || 'higher'} plan. Upgrade under Plan & billing.`;
}
export const PAID_PLANS = Object.keys(DEFAULT_PRICING.plans);

const r2 = (v) => Math.round(v * 100) / 100;
const planOf = (pricing, plan) => pricing.plans[plan] || pricing.plans.growth || Object.values(pricing.plans)[0];

/**
 * Who pays GST on a subscription, and how it splits.
 * `gst` = { registered, sellerState, buyerState } with two-digit GST state codes.
 * Place of supply is the customer's state; when it is unknown, our own state is used (CGST + SGST).
 */
export function gstSplit(pricing, subtotal, currency, gst = {}) {
  const rate = gst.registered && currency === 'inr' ? Number(pricing.gstRate ?? 18) : 0;
  const tax = r2((subtotal * rate) / 100);
  const inter = !!(gst.sellerState && gst.buyerState && gst.sellerState !== gst.buyerState);
  const cgst = inter ? 0 : r2(tax / 2);
  return { rate, tax, cgst, sgst: inter ? 0 : r2(tax - cgst), igst: inter ? tax : 0, supplyType: inter ? 'inter' : 'intra' };
}

/** `cycle` is "annual" or "monthly"; amounts returned are per billing period. `extraStorageGb` is beyond the plan. */
export function quotePrice(pricing, { plan = 'growth', seats = 5, cycle = 'annual', currency = 'inr', extraStorageGb, storageAddons = 0, coupon = '', gst, today = new Date().toISOString().slice(0, 10) } = {}) {
  const p = planOf(pricing, plan);
  const users = Math.min(Math.max(1, Math.floor(Number(seats) || 1)), p.maxUsers);
  const months = cycle === 'annual' ? 12 : 1;
  const uplift = cycle === 'monthly' ? pricing.monthlyUplift : 1;
  const unit = p[currency] * uplift;
  const list = unit * users * months;
  const volumePct = pricing.volume.find((v) => users >= v.from)?.pct || 0;
  const extraGb = Math.min(100000, Math.max(0, Math.floor(Number(extraStorageGb ?? storageAddons) || 0)));
  const storageRate = (pricing.storage?.[currency] ?? DEFAULT_PRICING.storage[currency]) * uplift;
  const storage = r2(extraGb * storageRate * months);
  const code = pricing.coupons?.[String(coupon).trim().toUpperCase()];
  const couponPct = code && (!code.until || code.until >= today) ? code.pct : 0;
  const seatsAmount = r2(list * (1 - volumePct / 100) * (1 - couponPct / 100));
  const subtotal = r2(seatsAmount + storage);
  const split = gstSplit(pricing, subtotal, currency, gst);
  return {
    users, months, list: Math.round(list), volumePct, couponPct, seatsAmount, extraGb, storage, storageRate: r2(storageRate),
    includedGb: users * p.storageGbPerUser, subtotal, ...split,
    total: r2(subtotal + split.tax),
    perUserMonth: users ? r2(seatsAmount / users / months) : 0,
    monthly: r2(subtotal / months),
  };
}

export const money = (v, currency = 'inr') => (currency === 'inr' ? '₹' : '$') + Number(v).toLocaleString(currency === 'inr' ? 'en-IN' : 'en-US', { maximumFractionDigits: currency === 'inr' ? 0 : 2 });

const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

/**
 * What an organisation may do right now.
 * active (paid) → grace (a few days after it ends) → lapsed (read-only);
 * trial → expired (read-only). Read-only accounts can still sign in, view, export and pay.
 */
export function entitlement(org, pricing, today = new Date().toISOString().slice(0, 10)) {
  const trial = pricing.trial || DEFAULT_PRICING.trial;
  const gb = 1024;
  if (org.is_platform) {
    const p = planOf(pricing, 'business');
    return { plan: 'business', state: 'internal', planName: p.name, seats: p.maxUsers, records: 1e9, storageMb: 1e6, features: p.features, readOnly: false };
  }
  const paid = org.paid_until && pricing.plans[org.plan];
  const grace = pricing.graceDays ?? DEFAULT_PRICING.graceDays;
  if (paid && org.paid_until >= today) return paidAccess(org, pricing, 'active');
  if (paid && addDays(org.paid_until, grace) >= today) return { ...paidAccess(org, pricing, 'grace'), graceEnds: addDays(org.paid_until, grace) };
  if (!org.paid_until && org.trial_ends && org.trial_ends >= today) {
    const p = planOf(pricing, trial.plan);
    return { plan: trial.plan, state: 'trial', planName: `${p.name} trial`, seats: trial.seats, records: trial.records, storageMb: trial.storageGb * gb, features: p.features, readOnly: false };
  }
  // Trial over or subscription lapsed: keep the data, stop new work until a plan is chosen.
  return { plan: 'none', state: org.paid_until ? 'lapsed' : 'expired', planName: 'No active plan', seats: 0, records: 0, storageMb: 0, features: ['export', 'gst', 'twofactor'], readOnly: true };

  function paidAccess(o, pr, state) {
    const p = planOf(pr, o.plan);
    const seats = Math.max(1, Number(o.seats) || 1);
    return {
      plan: o.plan, state, planName: p.name, seats, records: seats * p.recordsPerUser,
      storageMb: (seats * p.storageGbPerUser + (Number(o.storage_addons) || 0)) * gb, features: p.features, readOnly: false,
    };
  }
}

export const READ_ONLY_MESSAGE = 'Your free trial or subscription has ended. Your data is safe and you can still view and export it. Choose a plan under Plan & billing to keep working.';

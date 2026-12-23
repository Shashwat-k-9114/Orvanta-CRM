// Each request (and each business in the daily job) runs with its own region, so two businesses
// in different countries served at the same moment never see each other's currency or date.
import { AsyncLocalStorage } from 'node:async_hooks';
import { INDIA, regionOf, setRegionResolver } from '../shared/region.js';

const current = new AsyncLocalStorage();
setRegionResolver(() => current.getStore()?.region || INDIA);

/** Run `fn` with a region that useRegion() can set once the business is known. */
export const withRegion = (fn, org) => current.run({ region: org ? regionOf(org.settings) : INDIA }, fn);
export const useRegion = (org) => { const s = current.getStore(); if (s && org) s.region = regionOf(org.settings); return org; };

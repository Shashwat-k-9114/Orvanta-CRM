// The website's words for the visitor's country: Indian schemes and payment names appear only in India.
import { region, sampleText } from './region.js';

const INDIAN = /\b(GST(IN|R-?\d\w*)?|UPI|Tally|IndiaMART|80G|FCRA|ABHA|E-way|e-way|HSN|TDS|ITR|ROC|RERA|UDIN|TCS|PAN|TPA|Swiggy|Zomato|BHK|CA|LR|PUC|lorry|challans?|MakeMyTrip|Hindi|lakh|India(n)?)\b/;
/** Lines that only make sense in India are left out elsewhere. */
export const linesFor = (list, r = region()) => (r.india ? list : list.filter((x) => !INDIAN.test(typeof x === 'string' ? x : x.join(' '))).map((x) => (typeof x === 'string' ? sampleText(x, r) : x.map((y) => sampleText(y, r)))));
export const isIndian = (text) => INDIAN.test(text);

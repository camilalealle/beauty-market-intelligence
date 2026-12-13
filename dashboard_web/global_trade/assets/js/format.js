// Formatting helpers. Every formatter returns "N/A" for null: missing is never zero.
import { t, onLang } from './i18n.js';

// Live bindings: they change together with the interface language.
export let NA, MONTH_NAMES, MONTHS, locale;
const WORDS = {
  en: {
    na: 'N/A', locale: 'en-US', units: ['B', 'M', 'K'], decimal: '.',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    short: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  },
  // In Spanish "billón" is 10^12, so thousands of millions are written "mil M".
  es: {
    na: 'N/D', locale: 'es-CO', dates: 'es', units: ['\u00a0mil\u00a0M', '\u00a0M', '\u00a0mil'], decimal: ',',
    months: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    short: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  },
};
let W;
onLang(l => { W = WORDS[l]; NA = W.na; locale = W.locale; MONTH_NAMES = W.months; MONTHS = W.short; });
const fixed = (v, digits) => v.toFixed(digits).replace('.', W.decimal);

const isNum = v => typeof v === 'number' && Number.isFinite(v);

export function usd(v, digits = 1) {
  if (!isNum(v)) return NA;
  const sign = v < 0 ? '−' : '';
  const a = Math.abs(v);
  for (const [limit, unit] of [[1e9, W.units[0]], [1e6, W.units[1]], [1e3, W.units[2]]]) {
    // 0.9995 keeps values such as 999,990 from rendering as "$1000.0K".
    if (a >= limit * 0.9995) return `${sign}$${fixed(a / limit, a / limit >= 100 ? 0 : digits)}${unit}`;
  }
  return `${sign}$${a.toFixed(0)}`;
}
export const usdFull = v => isNum(v) ? `${v < 0 ? '−' : ''}$${Math.round(Math.abs(v)).toLocaleString(locale)}` : NA;
export function growth(v, digits = 1) {
  if (!isNum(v)) return NA;
  const r = Number(v.toFixed(digits));
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${fixed(Math.abs(r), digits)}%`;
}
export const share = (v, digits = 1) => isNum(v) ? `${fixed(v, digits)}%` : NA;
export const int = v => isNum(v) ? Math.round(v).toLocaleString(locale) : NA;
export const monthLabel = p => `${MONTHS[(p % 100) - 1]} ${Math.floor(p / 100)}`;
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Calendar date, e.g. "Dec 11, 2026" or "11 dic 2026". */
export const dateText = v => new Date(v).toLocaleDateString(W.dates || locale, { year: 'numeric', month: 'short', day: 'numeric' });
export const plural = (n, one, many = one + 's') => `${int(n)} ${n === 1 ? one : many}`;
export const flowName = f => t(f === 'X' ? 'exports' : 'imports');

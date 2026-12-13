// Interface language. English text in the code is the key; other languages live in i18n.<lang>.js
// and are downloaded only when selected. {0}, {1}… are placeholders and {0^} capitalises its value.
const KEY = 'bmi-lang';
export const LANGS = ['en', 'es'];
export let lang = 'en';
let dict = null;
const warned = new Set(), listeners = [];

/** Run when the language changes (number formats, month names…). */
export const onLang = fn => { listeners.push(fn); fn(lang); };

export function savedLang() {
  try { const l = localStorage.getItem(KEY); return LANGS.includes(l) ? l : 'en'; } catch { return 'en'; }
}
export async function setLang(l) {
  const next = l === 'es' ? (await import('./i18n.es.js')) : null;
  dict = next; lang = l;
  document.documentElement.lang = l;
  try { localStorage.setItem(KEY, l); } catch { /* storage may be blocked */ }
  for (const fn of listeners) fn(l);
}

const missing = key => { if (!warned.has(key)) { warned.add(key); console.warn(`Missing "${lang}" translation: ${key}`); } };

/** t('Plain text') or t`Text with ${value}`. A "|short" suffix allows a shorter translation where space is tight. */
export function t(text, ...values) {
  const key = Array.isArray(text) ? text.reduce((s, part, i) => `${s}{${i - 1}}${part}`) : text;
  let out = key.replace('|short', '');
  if (dict) { out = dict.TEXT[key]; if (out === undefined) { missing(key); out = key.replace('|short', ''); } }
  return values.length ? out.replace(/\{(\d+)(\^?)\}/g, (m, i, up) => {
    const v = String(values[i] ?? '');
    return up ? v.charAt(0).toUpperCase() + v.slice(1) : v;
  }) : out;
}

// Plain English for official names that read badly in a sentence.
const PLAIN = { 'Rep. of Korea': 'South Korea', 'China, Hong Kong SAR': 'Hong Kong (China SAR)', 'China, Macao SAR': 'Macao (China SAR)' };

/** Country, territory or partner name. The data files keep the official UN names in English. */
export function place(name) {
  if (!dict || name == null) return PLAIN[name] ?? name;
  const out = dict.PLACES[name];
  if (out === undefined) missing(name);
  return out ?? name;
}

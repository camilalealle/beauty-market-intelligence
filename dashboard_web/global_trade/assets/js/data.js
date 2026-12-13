// Data access: only the current files listed in DATA_DICTIONARY.md are read.
import { t } from './i18n.js';
const BASE = new URL('../../data/', import.meta.url);

async function getJSON(path, version, init) {
  const url = new URL(path, BASE);
  if (version) url.searchParams.set('v', version);
  let res;
  try { res = await fetch(url, init); } catch { throw new Error(t`Could not reach ${path}. Check your connection.`); }
  if (!res.ok) throw new Error(t`${path} is not available (HTTP ${res.status}).`);
  try { return await res.json(); } catch { throw new Error(t`${path} is not valid JSON.`); }
}

/** Files come either as a list of records or as { columns, data }. */
export function decode(json) {
  if (Array.isArray(json)) return json;
  const { columns, data } = json;
  return data.map(row => Object.fromEntries(columns.map((c, i) => [c, row[i]])));
}

const FILES = {
  trend: 'historical_trend.json', annual: 'comparable_annual.json', categories: 'category_growth.json', rankings: 'country_rankings.json',
  growth: 'country_growth.json', routes: 'top_relationships.json', coverage: 'coverage_annual.json',
};
/** metadata is revalidated on each visit; its timestamp then versions the other files. */
export async function load() {
  const meta = await getJSON('metadata.json', '', { cache: 'no-cache' });
  const tables = await Promise.all(Object.entries(FILES).map(async ([key, file]) => [key, decode(await getJSON(file, meta.generated_at))]));
  const topo = await getJSON('../assets/vendor/countries-110m.json'); // country outlines, not trade data
  return { meta, topo, ...Object.fromEntries(tables) };
}

/** Monthly trade by country (global_overview.json), read only when the partial year is first ranked by value. */
let monthly = null;
export function monthlyFile(version) {
  monthly ??= getJSON('global_overview.json', version).then(decode).catch(e => { monthly = null; throw e; });
  return monthly;
}

/** Bilateral records declared by one reporter (trade_partners/{id}.json). Read only when the composition chart asks
    for them, and kept for the rest of the visit; a failed download is not kept, so it can be tried again. */
const partners = new Map();
export function partnerFile(id, version) {
  if (!partners.has(id)) partners.set(id, getJSON(`trade_partners/${id}.json`, version).catch(e => { partners.delete(id); throw e; }));
  return partners.get(id);
}

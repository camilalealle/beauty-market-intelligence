// Pure analytical functions. No DOM access, so they can be tested against the pipeline output.
// Rule applied throughout: null means "not reported" and is never treated as zero.
const CUR = { M: 'imports_usd', X: 'exports_usd' };
const PREV = { M: 'imports_previous_year', X: 'exports_previous_year' };

export const filterRows = (rows, { year, cat, country } = {}) => rows.filter(r =>
  (year == null || r.year === year) && (!cat || cat === 'all' || r.hs_code === cat) && (country == null || r.country_id === country));

/** Sum of reported values; null when nothing was reported. */
export function total(rows, flow) {
  let s = 0, n = 0;
  for (const r of rows) { const v = r[CUR[flow]]; if (v != null) { s += v; n++; } }
  return n ? s : null;
}

/** Like-for-like growth: only country x category x month cells reported in both years. */
export function comparable(rows, flow) {
  let cur = 0, prev = 0; const entities = new Set(), months = new Set();
  for (const r of rows) {
    const a = r[CUR[flow]], b = r[PREV[flow]];
    if (a == null || b == null) continue;
    cur += a; prev += b; entities.add(r.country_id); months.add(r.month);
  }
  return { pct: prev > 0 ? (cur / prev - 1) * 100 : null, cur, prev, entities: entities.size, months: months.size };
}

export function months(rows, flow) {
  const s = new Set();
  for (const r of rows) if (r[CUR[flow]] != null) s.add(r.month);
  return s;
}

/** Balance only when both flows cover exactly the same months; otherwise N/A. */
export function balance(rows) {
  const m = months(rows, 'M'), x = months(rows, 'X');
  if (!m.size || m.size !== x.size || [...m].some(k => !x.has(k))) return null;
  return total(rows, 'X') - total(rows, 'M');
}

const groupBy = (rows, key) => { const g = new Map(); for (const r of rows) { const k = r[key]; let a = g.get(k); if (!a) g.set(k, a = []); a.push(r); } return g; };
export { groupBy };

/** Entities ranked by reported value, with reporting completeness and like-for-like growth. */
export function ranking(rows, flow) {
  const out = [];
  for (const [id, rs] of groupBy(rows, 'country_id')) {
    const v = total(rs, flow);
    if (v != null) out.push({ id, name: rs[0].country_name, value: v, months: months(rs, flow).size, growth: comparable(rs, flow).pct });
  }
  out.sort((a, b) => b.value - a.value);
  const sum = out.reduce((s, r) => s + r.value, 0);
  for (const r of out) r.share = sum ? r.value / sum * 100 : null;
  return out;
}

export const allPeriods = (from, to) => { const o = []; for (let p = from; p <= to; p = p % 100 === 12 ? p + 89 : p + 1) o.push(p); return o; };

/** Reported monthly totals (null where nobody reported). */
export function monthlySeries(rows, flow, periods) {
  const g = groupBy(rows, 'period');
  return periods.map(p => {
    const rs = g.get(p) || [];
    const ids = new Set(); for (const r of rs) if (r[CUR[flow]] != null) ids.add(r.country_id);
    return { p, v: total(rs, flow), n: ids.size };
  });
}
export function monthlyGrowth(rows, flow, periods) {
  const g = groupBy(rows, 'period');
  return periods.map(p => { const c = comparable(g.get(p) || [], flow); return { p, v: c.pct, n: c.entities }; });
}

/** Keep only country x category series reported in every month of the window. */
export function fixedPanel(rows, flow, periods) {
  const want = new Set(periods), cells = new Map();
  for (const r of rows) {
    if (!want.has(r.period) || r[CUR[flow]] == null) continue;
    const k = `${r.country_id}|${r.hs_code}`;
    let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(r);
  }
  const kept = [], ids = new Set();
  for (const a of cells.values()) if (a.length === periods.length) { for (const r of a) kept.push(r); ids.add(a[0].country_id); }
  return { rows: kept, entities: ids.size };
}

/** Seasonal index: month total / average month, pooled over complete years of a fixed panel. 100 = average month. */
export function seasonality(rows, flow, years) {
  const panel = fixedPanel(rows, flow, years.flatMap(y => allPeriods(y * 100 + 1, y * 100 + 12)));
  const sums = Array(12).fill(0);
  for (const r of panel.rows) sums[r.month - 1] += r[CUR[flow]];
  const mean = sums.reduce((a, b) => a + b, 0) / 12;
  return { index: mean ? sums.map(s => s / mean * 100) : Array(12).fill(null), entities: panel.entities };
}

/** Aggregate bilateral records to one value per partner. */
export function partnerTotals(rows, { flow, year, cat }) {
  const m = new Map();
  for (const r of rows) {
    if (r.flow_id !== flow || r.trade_value_usd == null) continue;
    if (year != null && Math.floor(r.date_id / 100) !== year) continue;
    if (cat && cat !== 'all' && r.hs_code !== cat) continue;
    m.set(r.partner_id, (m.get(r.partner_id) || 0) + r.trade_value_usd);
  }
  return m;
}

/** Concentration recalculated from aggregated partner values: never an average of monthly or category indices. */
export function concentration(totals) {
  const ranked = [...totals].filter(([, value]) => value > 0).map(([id, value]) => ({ id, value })).sort((a, b) => b.value - a.value);
  const sum = ranked.reduce((s, r) => s + r.value, 0);
  if (!(sum > 0)) return { total: null, count: 0, top1: null, top3: null, hhi: null, ranked: [] };
  let hhi = 0;
  for (const r of ranked) { r.share = r.value / sum * 100; hhi += r.share ** 2; }
  return { total: sum, count: ranked.length, top1: ranked[0].share, top3: ranked.slice(0, 3).reduce((s, r) => s + r.share, 0), hhi, ranked };
}

export const quantile = (values, q) => {
  const s = values.filter(v => v != null).sort((a, b) => a - b);
  if (!s.length) return null;
  const i = (s.length - 1) * q, lo = Math.floor(i);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo);
};

/** Descriptive, rule-based screens for a year and category. They are filters, not scores. */
export function marketScreens(all, year, cat) {
  const rows = all.filter(r => r.year === year && r.hs_code === cat);
  const before = new Map(all.filter(r => r.year === year - 1 && r.hs_code === cat).map(r => [r.country_id, r.imports_yoy_pct]));
  const size75 = quantile(rows.map(r => r.imports_usd), .75);
  const sizeMed = quantile(rows.map(r => r.imports_usd), .5);
  const growthMed = quantile(rows.map(r => r.imports_yoy_pct), .5);
  return {
    size75, sizeMed, growthMed,
    rows: rows.map(r => {
      const prior = before.get(r.country_id) ?? null, g = r.imports_yoy_pct;
      return {
        ...r, prior_yoy_pct: prior,
        large: r.imports_usd >= size75,
        emerging: g != null && g > 0 && r.imports_usd < sizeMed && g > growthMed,
        sustained: g != null && prior != null && g > 0 && prior > 0,
      };
    }),
  };
}

/** Entities with no records in `year` although an adjacent year is complete. */
export function missingEntities(rows, year) {
  const out = [];
  for (const [id, rs] of groupBy(rows, 'country_id')) {
    if (total(rs.filter(r => r.year === year), 'M') != null) continue;
    for (const ref of [year - 1, year + 1]) {
      const near = rs.filter(r => r.year === ref);
      if (months(near, 'M').size === 12) { out.push({ id, name: rs[0].country_name, ref, value: total(near, 'M') }); break; }
    }
  }
  return out.sort((a, b) => b.value - a.value);
}

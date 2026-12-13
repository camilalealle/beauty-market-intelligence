// All calculations of the dashboard, without any interface code. Growth figures come precomputed from the pipeline files;
// here they are only selected, ordered and, for shares, divided.
const FIELD = { M: 'imports', X: 'exports' }, ONE = { M: 'import', X: 'export' };
const BIG = 1e9; // countries above this value are named when they are missing from a ranking
const REST = /, nes$|^(Bunkers|Special Categories|Free Zones)$/; // UN residual codes, not places
const pct = (now, before) => before > 0 ? (now / before - 1) * 100 : null;
const AREAS = [97, 975]; // European Union and ASEAN: groups of countries, never a trade partner here
const SPAN = 8; // the partial year is compared over January–August: the months that the largest reporters have in common

/** Trade of one relationship by category, from the records of the country that declares it (trade_partners/{id}.json).
    A year is added only when the relationship has records in all twelve months, as in top_relationships; a category
    without records stays absent, never zero. `months` counts the months with records of each category in the years added.
    In the `cut` year only its first `cut.months` months are read, and all of them are needed. */
export function composition({ columns, data }, { declarant, partner, flow, years, cut = {} }) {
  const [D, R, P, H, F, V] = ['date_id', 'reporter_id', 'partner_id', 'hs_code', 'flow_id', 'trade_value_usd'].map(k => columns.indexOf(k));
  const seen = new Map(), cats = new Map();
  if (partner === declarant || AREAS.includes(partner) || partner < 1 || partner > 899) return { years: [], cats, total: 0 };
  for (const r of data) {
    if (r[R] !== declarant || r[P] !== partner || r[F] !== flow) continue;
    const y = Math.floor(r[D] / 100);
    if (!years.includes(y) || (y === cut.year && r[D] % 100 > cut.months)) continue;
    const o = seen.get(y) || seen.set(y, { months: new Set(), hs: new Map() }).get(y), c = o.hs.get(r[H]) || o.hs.set(r[H], { value: 0, months: new Set() }).get(r[H]);
    o.months.add(r[D] % 100); c.value += r[V]; c.months.add(r[D] % 100);
  }
  const full = years.filter(y => seen.get(y)?.months.size === (y === cut.year ? cut.months : 12));
  for (const y of full) for (const [code, c] of seen.get(y).hs) {
    const o = cats.get(code) || { value: 0, months: 0 };
    cats.set(code, { value: o.value + c.value, months: o.months + c.months.size });
  }
  return { years: full, cats, total: [...cats.values()].reduce((s, c) => s + c.value, 0) };
}

export function build({ meta, trend, annual, categories, rankings, growth, routes, coverage, topo }) {
  const byYear = list => [...list].sort((a, b) => a.year - b.year);
  const steady = byYear(trend), first = steady[0], last = steady.at(-1);
  const years = steady.map(r => r.year), full = meta.default_year, partial = meta.partial_year;

  /** Countries with twelve months of data, largest first. */
  /* The partial year is ranked over its first SPAN months, only for countries with data in each of them. Its values come from
     global_overview.json, read when the partial year is first shown in a ranking (`attach`). */
  const windowed = { M: [], X: [] };
  let attached = false;
  const attach = monthly => {
    for (const f of ['M', 'X']) {
      const key = `${FIELD[f]}_usd`, sum = new Map();
      for (const r of monthly) if (r.year === partial && r.month <= SPAN && r[key] != null) {
        const o = sum.get(r.country_id) || sum.set(r.country_id, { id: r.country_id, name: r.country_name, value: 0, months: new Set() }).get(r.country_id);
        o.value += r[key]; o.months.add(r.month);
      }
      const rows = [...sum.values()].filter(r => r.months.size === SPAN).sort((a, b) => b.value - a.value), total = rows.reduce((s, r) => s + r.value, 0);
      windowed[f] = rows.map((r, i) => ({ id: r.id, name: r.name, rank: i + 1, value: r.value, share: r.value / total * 100 }));
    }
    attached = true;
  };
  const ranking = (y, f) => {
    if (y === partial) return windowed[f];
    const value = `${FIELD[f]}_usd`, rank = `${ONE[f]}_rank`;
    const rows = rankings.filter(r => r.year === y && r[rank] != null).sort((a, b) => a[rank] - b[rank]);
    const total = rows.reduce((s, r) => s + r[value], 0);
    return rows.map(r => ({ id: r.country_id, name: r.country_name, rank: r[rank], value: r[value], share: r[value] / total * 100 }));
  };
  /** Large importers of earlier years that cannot be ranked in this one. */
  const absent = y => {
    const now = new Set(ranking(y, 'M').map(r => r.id)), seen = new Map();
    for (const r of byYear(rankings)) if (r.year < y && r.import_rank != null) seen.set(r.country_id, { id: r.country_id, name: r.country_name, value: r.imports_usd, year: r.year });
    return [...seen.values()].filter(r => !now.has(r.id) && r.value >= BIG).sort((a, b) => b.value - a.value);
  };
  /** Change in dollars by country. Full years need twelve equivalent months; the partial year keeps the months each country has. */
  const movers = (y, f, basis = 'prev') => {
    let rows;
    if (basis === 'start') {
      const start = new Map(ranking(first.year, f).map(r => [r.id, r.value]));
      rows = y === first.year ? [] : ranking(y, f).filter(r => start.has(r.id)).map(r => {
        const before = start.get(r.id);
        return { id: r.id, name: r.name, now: r.value, before, gain: r.value - before, pct: pct(r.value, before), months: 12 };
      });
    } else {
      rows = growth.filter(r => r.year === y).map(r => ({
        id: r.country_id, name: r.country_name, now: r[`${FIELD[f]}_current_usd`], before: r[`${FIELD[f]}_previous_usd`],
        gain: r[`${FIELD[f]}_growth_usd`], pct: r[`${FIELD[f]}_yoy_pct`], months: r[`comparable_${ONE[f]}_months`],
      })).filter(r => r.gain != null && r.months > 0 && (y === partial || r.months === 12));
    }
    return rows.sort((a, b) => b.gain - a.gain);
  };
  /** Flows declared by the importer. `pct` compares the same pair one year earlier. */
  const pairs = y => {
    const id = r => `${r.supplier_id}>${r.importer_id}`;
    const old = new Map(routes.filter(r => r.year === y - 1).map(r => [id(r), r.trade_value_usd]));
    return routes.filter(r => r.year === y && !REST.test(r.supplier)).sort((a, b) => b.trade_value_usd - a.trade_value_usd).map(r => ({
      from: r.supplier_id, fromName: r.supplier, to: r.importer_id, toName: r.importer, value: r.trade_value_usd, pct: y === partial ? null : pct(r.trade_value_usd, old.get(id(r))), // part of a year is not compared with a full one
    }));
  };
  /** The supplier that appears most often among the given routes. */
  const hub = list => {
    const n = new Map();
    for (const r of list) n.set(r.from, { id: r.from, name: r.fromName, count: (n.get(r.from)?.count || 0) + 1 });
    return [...n.values()].sort((a, b) => b.count - a.count)[0];
  };
  const cats = (y, f) => categories.filter(r => r.year === y).map(r => {
    const now = r[`${FIELD[f]}_current_usd`], before = r[`${FIELD[f]}_previous_usd`];
    return { code: r.hs_code, name: r.product_category, now, before, gain: now - before, pct: r[`${FIELD[f]}_yoy_pct`] };
  });
  const fastest = (y, f) => cats(y, f).sort((a, b) => b.pct - a.pct)[0];
  /** Consecutive years, ending in y, with the same fastest-growing category. */
  const streak = (y, f) => { const top = fastest(y, f)?.code; let n = 0; while (top && fastest(y - n, f)?.code === top) n++; return n; };

  /** Yearly trade and position of one country; a year without twelve months of data stays empty. */
  const history = id => years.map(year => {
    const r = rankings.find(q => q.country_id === id && q.year === year);
    return { year, M: r?.import_rank ? r.imports_usd : null, X: r?.export_rank ? r.exports_usd : null, rankM: r?.import_rank ?? null, rankX: r?.export_rank ?? null };
  });
  /** Months reported by each country in a year, including the partial one. */
  const presence = y => new Map(rankings.filter(r => r.year === y).map(r => [r.country_id, { name: r.country_name, months: r.import_months, exports: r.export_months }]));

  /* "All years": sums of current dollars over the complete years only, for countries with twelve months in every one of them.
     A country that misses any year is left out, never summed over fewer years. */
  const complete = f => {
    const rank = `${ONE[f]}_rank`, sets = years.map(y => new Set(rankings.filter(r => r.year === y && r[rank] != null).map(r => r.country_id)));
    return sets.reduce((a, s) => new Set([...a].filter(id => s.has(id))));
  };
  const cumulative = f => {
    const keep = complete(f), value = `${FIELD[f]}_usd`, sum = new Map();
    for (const r of rankings) if (keep.has(r.country_id) && years.includes(r.year)) sum.set(r.country_id, { id: r.country_id, name: r.country_name, value: (sum.get(r.country_id)?.value || 0) + r[value] });
    const rows = [...sum.values()].sort((a, b) => b.value - a.value), total = rows.reduce((s, r) => s + r.value, 0);
    return rows.map((r, i) => ({ ...r, rank: i + 1, share: r.value / total * 100 }));
  };
  /** Large countries ranked in some complete year but not in all of them: they are not in the cumulative ranking. */
  const outside = f => {
    const keep = complete(f), rank = `${ONE[f]}_rank`, value = `${FIELD[f]}_usd`, seen = new Map();
    for (const r of rankings) if (years.includes(r.year) && r[rank] != null && !keep.has(r.country_id)) {
      const o = seen.get(r.country_id) || { id: r.country_id, name: r.country_name, value: 0, years: 0 };
      seen.set(r.country_id, { ...o, value: Math.max(o.value, r[value]), years: o.years + 1 });
    }
    return [...seen.values()].filter(r => r.value >= BIG).sort((a, b) => b.value - a.value);
  };
  /** Routes summed over the complete years, only for importers with twelve months in every year. `years` counts the years summed. */
  const pairsAll = () => {
    const keep = complete('M'), sum = new Map();
    for (const r of routes) if (keep.has(r.importer_id) && years.includes(r.year) && !REST.test(r.supplier)) {
      const k = `${r.supplier_id}>${r.importer_id}`, o = sum.get(k);
      sum.set(k, { from: r.supplier_id, fromName: r.supplier, to: r.importer_id, toName: r.importer, value: (o?.value || 0) + r.trade_value_usd, years: (o?.years || 0) + 1, pct: null });
    }
    return [...sum.values()].sort((a, b) => b.value - a.value);
  };
  /** Years with data and years with twelve months of imports, by country, over the whole period. */
  const presenceAll = () => {
    const out = new Map();
    for (const r of rankings) {
      const o = out.get(r.country_id) || { name: r.country_name, years: 0, full: 0 };
      out.set(r.country_id, { ...o, years: o.years + 1, full: o.full + (years.includes(r.year) && r.import_months === 12 ? 1 : 0) });
    }
    return out;
  };

  /* Bilateral composition: imports are read from the destination, exports from the origin; the two are never added.
     `declarer` says who must declare the flow and whether it can (a reporter, complete in every year for "all"). */
  const reporters = new Set(rankings.map(r => r.country_id)), kinds = new Map(categories.map(r => [r.hs_code, r.product_category]));
  const declarer = (from, to, f, y) => {
    const id = f === 'M' ? to : from;
    return { id, partner: f === 'M' ? from : to, reports: reporters.has(id), complete: y !== 'all' || complete(f).has(id) };
  };
  /** Six categories, largest first; categories without records go last with a null value. Shares are of the declared value. */
  const mix = (file, from, to, f, y) => {
    const { id, partner } = declarer(from, to, f, y), c = composition(file, { declarant: id, partner, flow: f, years: y === 'all' ? years : [y], cut: { year: partial, months: SPAN } });
    const rows = [...kinds].map(([code, name]) => { const k = c.cats.get(code); return { code, name, value: k ? k.value : null, months: k ? k.months : 0, share: k && c.total > 0 ? k.value / c.total * 100 : null }; });
    return { rows: rows.sort((a, b) => (b.value ?? -1) - (a.value ?? -1)), total: c.total, years: c.years, possible: c.years.reduce((s, v) => s + (v === partial ? SPAN : 12), 0) };
  };

  const places = new Map();
  for (const r of rankings) places.set(r.country_id, r.country_name);
  for (const r of routes) { places.set(r.importer_id, r.importer); if (!REST.test(r.supplier)) places.set(r.supplier_id, r.supplier); }

  return {
    meta, topo, steady, years, full, partial, first, last, places, ranking, absent, movers, pairs, hub, cats, fastest, streak, history, presence,
    cumulative, outside, pairsAll, presenceAll, complete, declarer, mix, span: SPAN, attach, attached: () => attached,
    total: f => pct(last[`${FIELD[f]}_usd`], first[`${FIELD[f]}_usd`]),
    annual: byYear(annual), coverage: byYear(coverage), toDate: annual.find(r => r.year === partial),
  };
}

import * as data from '../data.js';
import * as M from '../metrics.js';
import { t, place } from '../i18n.js';
import { h, figure, notice, select, search, segmented, dataTable, tipRows, emptyState, loading, errorState, barList, step, findings, about } from '../ui.js';
import { usd, usdFull, growth, share, int, plural, NA } from '../format.js';
import { scatter } from '../charts.js';
import { DEF } from './country.js';
import * as S from './shared.js';

const years = rows => [...new Set(rows.map(r => r.year))].sort();
const yearOf = (state, rows) => { const ys = years(rows); return ys.includes(state.y) ? state.y : ys.at(-1); };
// Concentration only makes sense within one category, so "all" falls back to the largest one.
function catOf(state, rows) {
  if (state.cat !== 'all') return state.cat;
  const size = new Map();
  for (const r of rows) if (r.year === yearOf(state, rows)) size.set(r.hs_code, (size.get(r.hs_code) || 0) + r.imports_usd);
  return [...size].sort((a, b) => b[1] - a[1])[0][0];
}
const LENSES = [['all', 'All markets'], ['large', 'Large'], ['emerging', 'Emerging'], ['sustained', 'Sustained growth']];

export default {
  name: 'Market Opportunities',
  question: 'Which markets deserve deeper commercial research?',
  async load() {
    const [rows, names] = await Promise.all([data.opportunityRows(), data.partnerNames()]);
    return { rows, names };
  },
  filters(ctx) {
    const { state, set, data: { rows } } = ctx;
    const eff = { ...state, cat: catOf(state, rows) };
    return [
      S.key('y', segmented({ label: t('Complete year'), value: yearOf(state, rows), onChange: y => set({ y }), options: years(rows).map(y => ({ value: y, label: String(y) })) })),
      S.categoryFilter({ ...ctx, state: eff }, false),
      S.key('min', select({ label: t('Import size'), value: state.min, onChange: v => set({ min: Number(v) }), options: [[0, t('Any size')], [1e6, t('Over $1M')], [1e7, t('Over $10M')], [5e7, t('Over $50M')], [1e8, t('Over $100M')], [5e8, t('Over $500M')]].map(([value, label]) => ({ value, label })) })),
      S.key('dep', select({ label: t('Top supplier share'), value: state.dep, onChange: v => set({ dep: Number(v) }), options: [[100, t('Any share')], [50, t('Up to 50%')], [35, t('Up to 35%')], [25, t('Up to 25%')]].map(([value, label]) => ({ value, label })) })),
      S.key('q', search({ label: t('Find a market'), placeholder: t('Country name'), value: state.q, onChange: q => set({ q }) })),
    ];
  },
  filterValue: (k, state, d) => k === 'cat' ? catOf(state, d.rows) : k === 'y' ? yearOf(state, d.rows) : undefined,

  render({ data: d, meta, state, set }) {
    const y = yearOf(state, d.rows), cat = catOf(state, d.rows), label = S.catName(meta, cat);
    const screen = M.marketScreens(d.rows, y, cat);
    screen.rows = screen.rows.map(r => ({ ...r, country_name: place(r.country_name), main_supplier: place(r.main_supplier), en: r.country_name }));
    const norm = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const base = screen.rows.filter(r => r.imports_usd >= state.min && (r.top1_supplier_pct ?? 0) <= state.dep && norm(`${r.country_name} ${r.en}`).includes(norm(state.q)));
    const lens = LENSES.some(([k]) => k === state.lens) ? state.lens : 'all';
    const inLens = r => lens === 'all' || r[lens], rows = base.filter(inLens);
    const plotted = base.filter(r => r.imports_yoy_pct != null);
    const hasGrowth = screen.growthMed != null;

    const rule = {
      all: t`With a full year of data in ${y}`,
      large: t`Import ${usd(screen.size75)} or more: the top quarter`,
      emerging: hasGrowth ? t`Import less than ${usd(screen.sizeMed)} and grow more than ${growth(screen.growthMed)}` : t`Needs ${y - 1} data, which is not available.`,
      sustained: !years(d.rows).includes(y - 2) ? t`Needs ${y - 2} and ${y - 1} data, which is not available for both years.` : t`Grew in both ${y - 1} and ${y}`,
    };
    const lenses = h('div', { class: 'lenses', role: 'group', 'aria-label': t('Market groups') }, LENSES.map(([k, name]) =>
      h('button', { type: 'button', 'aria-pressed': String(lens === k), onclick: () => set({ lens: k }) }, h('b', {}, String(base.filter(r => k === 'all' || r[k]).length)), h('strong', {}, t(name)), h('span', {}, rule[k]))));

    /* Findings: only markets that pass the filters above. */
    const say = r => S.inText(r.country_name), see = r => [t`View ${r.country_name}`, () => set({ section: 'country', c: r.country_id, y, cat })];
    const from = r => r.main_supplier && r.top1_supplier_pct != null ? t` Main supplier: ${r.main_supplier} (${share(r.top1_supplier_pct, 0)}).` : '';
    const bySize = [...base].sort((a, b) => b.imports_usd - a.imports_usd), big = plotted.filter(r => r.large).sort((a, b) => b.imports_yoy_pct - a.imports_yoy_pct)[0], emerging = bySize.filter(r => r.emerging);
    const rely = base.filter(r => r.top1_supplier_pct > 50);
    const reliance = { claim: t`In ${rely.length} of ${base.length} markets, one supplier provides more than half of imports`, support: t('The data shows how much they depend on one origin, not how easy it is to enter.') };
    const largest = bySize[0] && { claim: t`${S.cap(say(bySize[0]))} is the largest market: ${usd(bySize[0].imports_usd)}`, support: from(bySize[0]).trim(), go: see(bySize[0]) };
    const breadth = plotted.length ? { claim: t`Imports grew in ${plotted.filter(r => r.imports_yoy_pct > 0).length} of ${plotted.length} markets`, support: t`Half of them changed by ${growth(M.quantile(plotted.map(r => r.imports_yoy_pct), .5))} or more against ${y - 1}.` }
      : { claim: t('These markets have no growth data'), support: t`They lack a complete ${y - 1} to compare with.` };
    const strongest = !big ? largest : big.imports_yoy_pct > 0
      ? { claim: t`${S.cap(say(big))} is the fastest-growing large market: ${growth(big.imports_yoy_pct)}`, support: t`It imports ${usd(big.imports_usd)}.${from(big)}`, go: see(big) }
      : { claim: t`No large market grew in ${y}`, support: t`The best result is ${say(big)} (${growth(big.imports_yoy_pct)}).`, go: see(big) };
    const rising = emerging[0] ? { claim: t`${S.cap(say(emerging[0]))} stands out among smaller markets: ${growth(emerging[0].imports_yoy_pct)}`, support: t`It is the largest emerging market, with ${usd(emerging[0].imports_usd)}.${from(emerging[0])}`, go: see(emerging[0]) } : reliance;
    const story = !base.length ? [{ claim: t('No market matches these filters.'), support: t('Widen the filters above to see findings.') }]
      : hasGrowth ? [breadth, strongest, rising]
        : [largest, reliance, { claim: t`Growth cannot be measured in ${y}`, support: t`There is no ${y - 1} data to compare with. Choose a later year to see changes.` }];

    const tip = r => tipRows(r.country_name, [[t('Imports'), usd(r.imports_usd)], [t`Change on ${y - 1}`, growth(r.imports_yoy_pct)], [t('Main supplier'), r.main_supplier], [t('Top supplier share'), share(r.top1_supplier_pct)]]);
    const pick = r => set({ m: state.m === r.country_id ? null : r.country_id });
    const noGrowth = base.length - plotted.length;
    const matrix = figure({
      name: t('Market map'), title: plotted.length ? t`${plotted.filter(r => r.imports_usd > screen.sizeMed && r.imports_yoy_pct > screen.growthMed).length} markets stand out in both size and growth` : t('Size and growth of each market'),
      sub: t`${label}, ${y}. Each point is a country: further right buys more, higher up grows more`,
      ...(plotted.length ? {
        draw: scatter({
          rows: plotted, size: r => r.imports_usd, growth: r => r.imports_yoy_pct, refX: screen.sizeMed, refY: screen.growthMed, refXLabel: t`Midpoint ${usd(screen.sizeMed)}`, refYLabel: t`Midpoint ${growth(screen.growthMed)}`,
          highlighted: inLens, selected: state.m, onSelect: pick, fmtX: usd, fmtY: growth, tip, label: t('Market matrix of import size against growth'),
        }),
      } : { chart: emptyState(hasGrowth ? t('No market matches these filters.') : t`Growth in ${y} needs ${y - 1} data, which is not available. The table below still shows size and suppliers.`) }),
      note: plotted.length > 0 && [t('The midpoint (median) splits all markets into two equal halves; the title counts those above it on both axes. Horizontally, each mark is 10 times the previous one. '), t('Triangles mark changes beyond the scale, with their real value. '), noGrowth ? t`${plural(noGrowth, t('market'), t('markets'))} without a comparable ${y - 1} appear only in the table.` : ''],
    });

    const sel = screen.rows.find(r => r.country_id === state.m);
    const panel = h('section', { class: 'figure detail', 'aria-live': 'polite' });
    if (!sel) {
      panel.append(h('h3', {}, t('Select a market')), h('p', { class: 'note' }, t('Choose a point or a table row to see who supplies it.')),
        h('dl', { class: 'guide' },
          h('dt', {}, t('Top right')), h('dd', {}, t('Larger markets that grow more than most.')),
          h('dt', {}, t('Top left')), h('dd', {}, t('Smaller markets that grow more than most.')),
          h('dt', {}, t('One dominant supplier')), h('dd', {}, t('It can mean an established leader or a need to diversify. The data does not say which.'))));
    } else {
      const row = (k, v) => [h('dt', {}, k), h('dd', { class: v === NA ? 'na' : '' }, v)];
      const host = h('div', {}, loading(t('Loading suppliers…')));
      panel.append(h('header', {}, h('h3', {}, sel.country_name), h('button', { type: 'button', class: 'mini', onclick: () => set({ m: null }) }, t('Close'))),
        h('dl', { class: 'facts' }, row(t('Imports'), usd(sel.imports_usd)), row(t`Change on ${y - 1}`, growth(sel.imports_yoy_pct)), row(t('Balance'), usd(sel.trade_balance_usd))),
        h('h4', {}, t('Main suppliers')), host,
        about('market', h('dl', { class: 'facts' }, row(t('Yearly growth, 2 years'), growth(sel.imports_cagr_2y_pct)), row(t('Three largest suppliers'), share(sel.top3_suppliers_pct)), row(t('Concentration (HHI)'), int(sel.supplier_hhi)), row(t('Number of suppliers'), int(sel.supplier_count))), t('More indicators')),
        h('button', { type: 'button', class: 'btn', onclick: () => set({ section: 'country', c: sel.country_id, y, cat }) }, t('Open country profile')));
      const fill = async () => {
        try {
          const c = M.concentration(M.partnerTotals(await data.tradePartners(sel.country_id), { flow: 'M', year: y, cat }));
          host.replaceChildren(barList({ flow: 'M', rows: c.ranked.slice(0, 5).map(r => { const n = place(d.names.get(r.id)) || t`Partner ${r.id}`; return { label: n, value: r.value, text: share(r.share), tip: tipRows(n, [[t('Value'), usd(r.value, 2)], [t('Share of imports'), share(r.share)]]) }; }) }));
        } catch (e) { host.replaceChildren(errorState(e.message, () => { host.replaceChildren(loading(t('Loading suppliers…'))); fill(); })); }
      };
      fill();
    }

    const cols = [
      { key: 'country_name', label: t('Market') },
      { key: 'imports_usd', label: t('Imports'), csv: t('Imports (USD)'), num: 1, fmt: v => usd(v) },
      { key: 'imports_yoy_pct', label: t`Change on ${y - 1}`, csv: t('Import growth YoY (%)'), num: 1, fmt: v => growth(v), hint: t`Change in annual imports against ${y - 1}. Both years must be complete.` },
      { key: 'imports_cagr_2y_pct', label: t('Yearly growth, 2 years'), csv: t('Import CAGR 2 years (%)'), num: 1, fmt: v => growth(v), hint: t`Average yearly growth since ${y - 2} (CAGR). Empty when ${y - 2} is incomplete.` },
      { key: 'trade_balance_usd', label: t('Balance'), csv: t('Trade balance (USD)'), num: 1, fmt: v => usd(v), hint: t('Exports minus imports. Empty when either one is incomplete.') },
      { key: 'main_supplier', label: t('Main supplier') },
      { key: 'top1_supplier_pct', label: t('Its share'), csv: t('Top supplier share (%)'), num: 1, fmt: v => share(v), hint: DEF.top1 },
      { key: 'top3_suppliers_pct', label: t('Top 3'), csv: t('Top 3 suppliers share (%)'), num: 1, fmt: v => share(v), hint: DEF.top3 },
      { key: 'supplier_hhi', label: t('HHI'), csv: t('Supplier HHI'), num: 1, fmt: int, hint: DEF.hhi },
      { key: 'supplier_count', label: t('Suppliers'), csv: t('Supplier partners'), num: 1, fmt: int },
    ];
    const full = state.cols === 'all', shown = full ? cols : cols.filter(c => ['country_name', 'imports_usd', 'imports_yoy_pct', 'main_supplier', 'top1_supplier_pct'].includes(c.key));
    const sort = { key: shown.some(c => c.key === state.sort) ? state.sort : 'imports_usd', dir: state.dir === 1 ? 1 : -1 };
    const sorted = [...rows].sort((a, b) => {
      const p = a[sort.key], q = b[sort.key];
      if (p == null || q == null) return (p == null) - (q == null); // N/A always last
      return (typeof p === 'string' ? p.localeCompare(q) : p - q) * sort.dir;
    });
    const onSort = k => set(k === sort.key ? { dir: -sort.dir } : { sort: k, dir: k === 'country_name' || k === 'main_supplier' ? 1 : -1 });
    const table = figure({
      name: t('Market comparison'), title: t`Compare ${plural(rows.length, t('market'), t('markets'))} one by one`, sub: t`Group: ${t(LENSES.find(([k]) => k === lens)[1])}. Select a column title to sort`,
      controls: rows.length > 0 && segmented({ label: t('Columns'), value: full ? 'all' : 'key', onChange: v => set({ cols: v }), options: [{ value: 'key', label: t('Essential') }, { value: 'all', label: t('All indicators') }] }), cls: 'wide tall',
      body: rows.length ? dataTable({ cols: shown, rows: sorted, caption: t('Market comparison'), onRow: pick, selected: r => r.country_id === state.m, sort, onSort })
        : emptyState(t('No market matches these filters.'), h('button', { type: 'button', class: 'btn', onclick: () => set({ lens: 'all', min: 0, dep: 100, q: '' }) }, t('Clear filters'))),
      table: rows.length > 0 && { cols, rows: sorted },
      note: t('Supplier shares and concentration (HHI) are still being validated. The CSV includes every indicator.'),
    });

    return [
      step(1), findings(story),
      state.y !== y && notice(h('strong', {}, t`Showing ${y}. `), t`This section needs complete years, so ${state.y} is not available.`),
      h('p', { class: 'caveat' }, t('These are clues about where to look first, not recommendations. They say nothing about profits, regulation or consumer demand.')),
      step(2), lenses, step(3), h('div', { class: 'cols split' }, matrix, panel), step(4), table];
  },
};

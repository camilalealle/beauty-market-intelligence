import * as data from '../data.js';
import * as M from '../metrics.js';
import { t, place } from '../i18n.js';
import { h, figure, kpis, notice, tipRows, emptyState, step, findings } from '../ui.js';
import { usd, usdFull, growth, share, flowName, monthLabel, NA } from '../format.js';
import { lineChart, choropleth } from '../charts.js';
import * as S from './shared.js';

/** Map classes: quantile breaks rounded to one significant digit. */
function breaksFor(values) {
  const nice = v => { const p = 10 ** Math.floor(Math.log10(v)); return Math.round(v / p) * p; };
  return values.length ? [...new Set([.2, .4, .6, .8, .93].map(q => nice(M.quantile(values, q))))] : [];
}

export default {
  name: 'Global Overview',
  question: 'How is international beauty and personal care trade behaving?',
  load: async () => {
    const [rows, topo] = await Promise.all([data.globalRows(), data.worldMap().catch(() => null)]);
    return { rows, topo };
  },
  filters: ctx => [S.yearFilter(ctx), S.categoryFilter(ctx)],

  render({ data: { rows, topo }, meta, state, set }) {
    const { y, flow } = state, year = M.filterRows(rows, { year: y, cat: state.cat });
    const val = { M: M.total(year, 'M'), X: M.total(year, 'X') };
    const cmp = { M: M.comparable(year, 'M'), X: M.comparable(year, 'X') };
    const rank = { M: M.ranking(year, 'M'), X: M.ranking(year, 'X') };
    const period = S.periodName(meta, y);
    const reporters = meta.countries.filter(c => c.include_in_global);
    const expected = S.isPartial(meta, y) ? S.lastPeriod(meta) % 100 : 12;
    const complete = rank.M.filter(r => r.months === expected).length;
    const hasGrowth = cmp.M.pct != null || cmp.X.pct != null;

    const cats = meta.categories.map(c => {
      const rs = M.filterRows(rows, { year: y, cat: c.hs_code });
      return { code: c.hs_code, name: t(c.product_category), M: M.total(rs, 'M'), X: M.total(rs, 'X'), growth: M.comparable(rs, 'M').pct };
    }).sort((a, b) => b.M - a.M);
    for (const f of ['M', 'X']) {
      const sum = cats.reduce((s, c) => s + (c[f] || 0), 0);
      for (const c of cats) c[`s${f}`] = c[f] == null ? null : c[f] / sum * 100;
    }

    /* Findings */
    const buyer = rank.M[0], seller = rank.X[0], say = r => S.inText(place(r.name)), open = r => [t`View ${place(r.name)}`, () => set({ section: 'country', c: r.id })];
    const trade = hasGrowth
      ? { claim: S.tradeClaim(cmp.M.pct, cmp.X.pct), support: t`Against ${y - 1}, counting only countries and months with data in both years (${share(cmp.M.cur / val.M * 100, 0)} of import value).` }
      : { claim: t`Growth cannot be measured in ${y}`, support: t`There is no ${y - 1} data to compare with. Choose a later year to see changes.` };
    const leaders = buyer && seller && {
      claim: buyer.id === seller.id ? t`${S.cap(say(buyer))} leads both purchases and sales` : t`${S.cap(say(buyer))} leads purchases; ${say(seller)} leads sales`,
      support: t`They account for ${usd(buyer.value)} of imports (${share(buyer.share, 0)} of the total) and ${usd(seller.value)} of exports (${share(seller.share, 0)}).`, go: open(buyer),
    };
    const moving = cats.filter(c => c.growth != null).sort((a, b) => b.growth - a.growth), large = rank.M.slice(0, 10).filter(r => r.growth != null).sort((a, b) => b.growth - a.growth);
    const third = state.cat === 'all'
      ? { claim: t`${cats[0].name} makes up ${share(cats[0].sM, 0)} of imports`,
        support: moving.length > 1 ? t`Strongest change on ${y - 1}: ${moving[0].name} (${growth(moving[0].growth)}). Weakest: ${moving.at(-1).name} (${growth(moving.at(-1).growth)}).` : t`That is ${usd(cats[0].M)} of the ${usd(val.M)} reported.`,
        go: [t('Compare categories'), () => set({ section: 'product' })] }
      : large.length > 1 && { claim: t`${S.cap(say(large[0]))} shows the strongest change among the largest buyers: ${growth(large[0].growth)}`,
        support: t`Among the ${large.length} largest buyers with ${y - 1} data, the weakest is ${say(large.at(-1))} (${growth(large.at(-1).growth)}).`, go: open(large[0]) };

    const strip = kpis([
      { label: t('Imports'), key: 'M', value: usd(val.M), ctx: t`${rank.M.length} countries, ${S.monthSpan(meta, y)}`, hint: t('Sum of the import values declared by each country. Regional groups such as the European Union are excluded to avoid counting the same trade twice.') },
      { label: t('Exports'), key: 'X', value: usd(val.X), ctx: t`${rank.X.length} countries, ${S.monthSpan(meta, y)}`, hint: t('Sum of the export values declared by each country. It does not match imports because the countries that report and the way goods are valued differ.') },
      { label: t('Countries with complete data'), value: t`${complete} of ${reporters.length}`, ctx: t`with all ${expected} months of imports`, hint: t('Countries and territories whose imports have a value in every month of the selected period.') },
    ]);

    const missing = M.missingEntities(M.filterRows(rows, { cat: state.cat }), y);
    const gap = missing.length > 0 && notice(h('strong', {}, t`No ${y} data for: `),
      missing.slice(0, 3).map((e, i) => [i ? ', ' : '', h('button', { type: 'button', class: 'link', onclick: () => set({ section: 'country', c: e.id, y: e.ref }) }, place(e.name)), i ? '' : t` (${usd(e.value)} of imports in ${e.ref})`]),
      missing.length > 3 ? t` and ${missing.length - 3} more. ` : '. ', t('Real totals are higher than shown.'));

    const max = Math.max(...cats.flatMap(c => [c.M || 0, c.X || 0]));
    const catFig = figure({
      fold: true, name: t('Trade by category'), title: t`The two largest categories make up ${share(cats[0].sM + cats[1].sM, 0)} of imports`,
      sub: t`Value in ${period} and share of the six categories`, legend: S.flows(),
      chart: h('ul', { class: 'pairs' }, cats.map(c => h('li', { class: state.cat !== 'all' && state.cat !== c.code ? 'dim' : '' },
        h('button', { type: 'button', class: 'link nm', onclick: () => set({ section: 'product', cat: c.code }) }, c.name),
        S.flows().map(([f]) => h('div', { class: `pair flow-${f}` },
          h('span', { class: 'bar-track' }, h('span', { class: 'bar-fill', style: `width:${(c[f] || 0) / max * 100}%` })),
          h('span', { class: 'bar-value' }, usd(c[f])), h('span', { class: 'bar-aux' }, share(c[`s${f}`], 0))))))),
      table: {
        cols: [{ key: 'name', label: t('Category') }, { key: 'code', label: t('HS heading') }, { key: 'M', label: t('Imports (USD)'), num: 1, fmt: usdFull }, { key: 'sM', label: t('Import share (%)'), num: 1, fmt: v => share(v) }, { key: 'X', label: t('Exports (USD)'), num: 1, fmt: usdFull }, { key: 'sX', label: t('Export share (%)'), num: 1, fmt: v => share(v) }],
        rows: cats,
      },
      note: t('Shares refer to trade reported in this data, not to what people consume.'),
    });

    const periods = M.allPeriods(y * 100 + 1, y * 100 + expected);
    const gs = S.flows().map(([f, l]) => ({ key: f, label: l, values: M.monthlyGrowth(year, f, periods) }));
    const counts = gs.flatMap(s => s.values.map(d => ({ p: d.p, n: d.n }))), most = Math.max(...counts.map(c => c.n)), thin = counts.filter(c => c.n < most / 2).sort((a, b) => a.p - b.p)[0];
    const measured = gs[0].values.filter(d => d.v != null);
    const growthFig = figure({
      fold: true, name: t('Monthly growth'), title: measured.length ? t`Imports grew in ${measured.filter(d => d.v > 0).length} of ${measured.length} months` : t('Monthly growth'),
      sub: t`Change of each month against the same month of ${y - 1}`, legend: hasGrowth && S.flows(),
      ...(hasGrowth
        ? { draw: lineChart({ series: gs, fmt: v => growth(v), axisFmt: v => growth(v, 0), height: 290, label: t('Monthly growth'), unitN: t('Countries compared') }) }
        : { chart: emptyState(t`${NA}. The data starts in January ${Math.floor(S.firstPeriod(meta) / 100)}, so ${y} has no earlier year to compare with.`) }),
      table: hasGrowth && {
        cols: [{ key: 'm', label: t('Month') }, { key: 'M', label: t('Import growth (%)'), num: 1, fmt: v => growth(v) }, { key: 'nM', label: t('Countries compared, imports'), num: 1 }, { key: 'X', label: t('Export growth (%)'), num: 1, fmt: v => growth(v) }, { key: 'nX', label: t('Countries compared, exports'), num: 1 }],
        rows: periods.map((p, i) => ({ m: S.isoMonth(p), M: gs[0].values[i].v, nM: gs[0].values[i].n, X: gs[1].values[i].v, nX: gs[1].values[i].n })),
      },
      note: hasGrowth && t`A single month can move because of shipping or reporting dates, so look at several months together.${thin ? t` From ${monthLabel(thin.p)} only ${thin.n} countries or fewer can be compared, against ${most} earlier in the year: read those points with caution.` : ''}`,
    });

    const values = new Map(reporters.map(c => [c.country_id, { name: c.country_name, value: null }]));
    for (const r of rank[flow]) values.set(r.id, r);
    const breaks = breaksFor(rank[flow].map(r => r.value));
    const mapTip = (v, geoName) => !v ? tipRows(place(geoName), [], t('This country is not in the data. That does not mean it has no trade.'))
      : v.value == null ? tipRows(place(v.name), [], t`No ${flowName(flow)} in the ${y} data. Select to see other years.`)
        : tipRows(place(v.name), [[S.cap(flowName(flow)), usd(v.value, 2)], [t('Change on a year earlier'), growth(v.growth)], [t('Months with data'), t`${v.months} of 12`]]);
    const classes = breaks.map((b, i) => [i, i ? t`${usd(breaks[i - 1], 0)} to ${usd(b, 0)}` : t`Under ${usd(b, 0)}`]);
    if (breaks.length) classes.push([breaks.length, t`Over ${usd(breaks.at(-1), 0)}`]);
    const mapFig = figure({
      fold: true, name: t('World map'), title: t`Map: ${rank[flow].length} of ${reporters.length} countries have ${flowName(flow)} data`,
      sub: t`Value by country in ${period}. Select a country to open its profile`,
      controls: h('div', { class: 'row' }, S.flowFilter({ state, set }),
        h('div', { class: 'scale' }, classes.map(([i, text]) => h('span', {}, h('i', { class: `swatch seq-${flow}-${i}` }), text)), h('span', {}, h('i', { class: 'swatch none' }), t('No data')))),
      ...(topo
        ? { draw: choropleth({ topo, values, breaks, flow, tip: mapTip, onSelect: id => set({ section: 'country', c: id }), label: t`Map of ${flowName(flow)} in ${period}` }) }
        : { chart: emptyState(t('The map could not be loaded. The same figures are available as a table.')) }),
      table: S.rankingData(rank[flow]),
      note: t('Striped areas have no data, which is different from zero trade. Borders are illustrative and small territories appear only in the table.'),
    });

    return [step(1), findings([trade, leaders, third]), S.partialNotice(meta, y), gap,
      step(2), strip,
      step(3), figure({ ...S.trend({ rows, meta, state, set }), cls: 'wide' }),
      h('div', { class: 'cols' }, ['M', 'X'].map(f => S.rankCard(rank[f], { flow: f, y, meta, set }))),
      step(4), h('div', { class: 'folds' }, catFig, growthFig, mapFig)];
  },
};

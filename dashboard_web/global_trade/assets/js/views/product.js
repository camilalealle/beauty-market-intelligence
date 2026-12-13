import * as data from '../data.js';
import * as M from '../metrics.js';
import { t, place } from '../i18n.js';
import { h, figure, dataTable, step, findings } from '../ui.js';
import { usd, growth, share, flowName, MONTHS, MONTH_NAMES, NA } from '../format.js';
import { sparkline } from '../charts.js';
import * as S from './shared.js';

export default {
  name: 'Product Intelligence',
  question: 'Which product categories are largest, and which are moving fastest?',
  load: async () => ({ rows: await data.globalRows() }),
  filters: ctx => [S.yearFilter(ctx), S.flowFilter(ctx), S.categoryFilter(ctx)],

  render({ data: { rows }, meta, state, set }) {
    const { y, flow } = state, period = S.periodName(meta, y), full = S.lastFullYear(meta);
    const panel = M.allPeriods((full - 1) * 100 + 1, full * 100 + 12), word = flowName(flow);

    const cats = meta.categories.map(c => {
      const all = M.filterRows(rows, { cat: c.hs_code }), year = M.filterRows(all, { year: y }), cmp = M.comparable(year, flow);
      return {
        code: c.hs_code, name: t(c.product_category), value: M.total(year, flow), growth: cmp.pct, base: cmp.entities || null,
        trend: M.monthlySeries(M.fixedPanel(all, flow, panel).rows, flow, panel).map(d => d.v), season: M.seasonality(all, flow, [full - 1, full]),
      };
    });
    const sum = cats.reduce((s, c) => s + (c.value || 0), 0), max = Math.max(...cats.map(c => c.value || 0));
    for (const c of cats) c.share = c.value == null ? null : c.value / sum * 100;
    const bySize = [...cats].sort((a, b) => b.value - a.value), moving = cats.filter(c => c.growth != null).sort((a, b) => b.growth - a.growth);

    /* Findings: about the six categories, or about the selected one. */
    const focus = M.filterRows(rows, { year: y, cat: state.cat }), rank = { M: M.ranking(focus, 'M'), X: M.ranking(focus, 'X') };
    const noGrowth = { claim: t`Growth cannot be measured in ${y}`, support: t`There is no ${y - 1} data to compare with. Choose a later year to see changes.` };
    const one = cats.find(c => c.code === state.cat), big = bySize[0];
    let story;
    if (one) {
      const all = M.comparable(M.filterRows(rows, { year: y }), flow).pct, [lead, ...next] = rank[flow], say = r => S.inText(place(r.name));
      story = [
        { claim: t`${one.name} represents ${share(one.share, 0)} of ${word}`, support: t`It ranks ${bySize.indexOf(one) + 1} of ${cats.length} categories by value, with ${usd(one.value)} in ${period}.` },
        one.growth == null ? noGrowth : {
          claim: one.growth > all ? t`Its change beats the six categories together: ${growth(one.growth)}` : t`Its change is below the six categories together: ${growth(one.growth)}`,
          support: t`The total changed ${growth(all)} against ${y - 1}, counting only countries and months with data in both years.` },
        lead && {
          claim: flow === 'M' ? t`${S.cap(say(lead))} is the largest buyer, with ${share(lead.share, 0)}` : t`${S.cap(say(lead))} is the largest seller, with ${share(lead.share, 0)}`,
          support: next.length > 1 && t`Followed by ${S.listText(next.slice(0, 2).map(say))}.`, go: [t`View ${place(lead.name)}`, () => set({ section: 'country', c: lead.id })] },
      ];
    } else {
      const idx = M.seasonality(rows, flow, [full - 1, full]).index, hi = idx.indexOf(Math.max(...idx)), lo = idx.indexOf(Math.min(...idx)), last = moving.at(-1);
      const focusOn = c => [t`See only ${c.name}`, () => set({ cat: c.code })];
      story = [
        { claim: t`${big.name} is the largest category: ${share(big.share, 0)} of ${word}`, support: t`It adds up to ${usd(big.value)} in ${period}. Next is ${bySize[1].name}, with ${usd(bySize[1].value)}.`, go: focusOn(big) },
        moving.length ? { claim: moving[0].growth > 0 ? t`${moving[0].name} is growing the fastest: ${growth(moving[0].growth)}` : t`No category grew against ${y - 1}`, support: t`Against ${y - 1}. The weakest change is in ${last.name} (${growth(last.growth)}).`, go: focusOn(moving[0]) } : noGrowth,
        idx[hi] != null && { claim: t`${MONTH_NAMES[hi]} is the strongest month for ${word}`, support: t`It was ${share(idx[hi] - 100, 0)} above an average month in ${full - 1} and ${full}. The weakest was ${MONTH_NAMES[lo]}, ${share(100 - idx[lo], 0)} below.` },
      ];
    }

    const cols = [
      { key: 'name', label: t('Category') },
      { key: 'value', label: t('Value'), csv: t`${S.cap(word)} (USD)`, num: 1, fmt: v => usd(v) },
      { key: 'share', label: t('Share of the six'), csv: t('Share of six categories (%)'), fmt: v => h('span', { class: `inbar flow-${flow}` }, h('span', { class: 'bar-track' }, h('span', { class: 'bar-fill', style: `width:${(v || 0) / (max / sum * 100) * 100}%` })), share(v, 0)) },
      { key: 'growth', label: t`Change on ${y - 1}`, csv: t('Change on a year earlier (%)'), num: 1, fmt: v => growth(v) },
      { key: 'base', label: t('Countries compared'), num: 1, fmt: v => v ?? NA },
    ];
    const compare = figure({
      name: t('Category comparison'), cls: 'wide',
      title: moving.length ? t`In ${moving.filter(c => c.growth > 0).length} of ${moving.length} categories, ${word} grew` : t`Size of the six categories in ${y}`,
      sub: t`${S.cap(word)}, ${period}. Select a category to focus the page on it`,
      body: dataTable({
        caption: t('Category comparison'), rows: bySize, onRow: r => set({ cat: state.cat === r.code ? 'all' : r.code }), selected: r => r.code === state.cat,
        cols: [...cols.filter(c => c.key !== 'base'), { key: 'trend', label: t`Monthly trend, ${full - 1}–${full}`, fmt: v => sparkline(v, flow, 170, 36) }],
      }),
      table: { cols: [{ key: 'code', label: t('HS heading') }, ...cols], rows: bySize },
      note: t('Change counts only countries and months with data in both years. Trend lines show each category against its own average, all on the same scale, for a fixed group of countries.'),
    });

    // Diverging tint around 100 (the average month); the printed number carries the value.
    const tint = v => { const d = v - 100, s = Math.abs(d) < 3 ? 0 : Math.abs(d) < 8 ? 1 : 2; return s ? `${d > 0 ? 'up' : 'dn'}${s}` : 'mid'; };
    const season = figure({
      fold: true, name: t('Strongest and weakest months'), title: t('Strongest and weakest months of each category'),
      sub: t`${S.cap(word)} in ${full - 1} and ${full}. 100 is an average month; 110 is 10% above it`,
      body: h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': t('Strongest and weakest months') }, h('table', { class: 'heat' },
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, t('Category')), MONTHS.map(m => h('th', { scope: 'col' }, m)))),
        h('tbody', {}, cats.map(c => h('tr', { class: state.cat === c.code ? 'focus' : '' }, h('th', { scope: 'row' }, c.name),
          c.season.index.map(v => h('td', { class: v == null ? 'na' : tint(v) }, v == null ? NA : v.toFixed(0)))))))),
      table: { cols: [{ key: 'name', label: t('Category') }, ...MONTHS.map(m => ({ key: m, label: m, num: 1 }))], rows: cats.map(c => ({ name: c.name, ...Object.fromEntries(MONTHS.map((m, i) => [m, c.season.index[i] == null ? null : +c.season.index[i].toFixed(1)])) })) },
      note: t`Only two complete years and a fixed group of ${Math.min(...cats.map(c => c.season.entities))} to ${Math.max(...cats.map(c => c.season.entities))} countries, so take it as a guide. February is slightly lower because it has fewer days.`,
    });

    return [one && h('div', { class: 'band' }, h('h2', { class: 'entity' }, one.name), h('button', { type: 'button', class: 'link', onclick: () => set({ cat: 'all' }) }, t('Show all categories'))),
      step(1), findings(story), S.partialNotice(meta, y), step(2), compare,
      step(3), figure({ ...S.trend({ rows, meta, state, set, flow }), cls: 'wide' }),
      h('div', { class: 'cols' }, ['M', 'X'].map(f => S.rankCard(rank[f], { flow: f, y, meta, set }))),
      step(4), h('div', { class: 'folds' }, season, h('p', {}, h('button', { type: 'button', class: 'link', onclick: () => set({ section: 'opportunities' }) }, t('See which markets are growing'))))];
  },
};

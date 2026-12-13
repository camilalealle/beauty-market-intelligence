import * as data from '../data.js';
import * as M from '../metrics.js';
import { t, place } from '../i18n.js';
import { h, figure, kpis, barList, notice, combobox, tipRows, emptyState, loading, errorState, dataTable, step, findings } from '../ui.js';
import { usd, usdFull, growth, share, int, MONTH_NAMES, NA } from '../format.js';
import { lineChart } from '../charts.js';
import * as S from './shared.js';

export const DEF = {
  get top1() { return t('Share of imports that comes from the largest supplier.'); },
  get top3() { return t('Combined share of the three largest suppliers.'); },
  get hhi() { return t('Supplier concentration index (HHI). It runs from near 0, many small suppliers, to 10,000, a single supplier. The method is still being validated.'); },
};
const current = (state, d) => state.c ?? d.defaultId;

export default {
  name: 'Country Intelligence',
  question: 'What does each country buy, sell, and who does it depend on?',
  async load() {
    const [rows, names, meta] = await Promise.all([data.countryRows(), data.partnerNames(), data.metadata()]);
    const domestic = new Set(meta.countries.filter(c => c.include_in_global).map(c => c.country_id)), global = rows.filter(r => domestic.has(r.country_id));
    const top = M.ranking(M.filterRows(global, { year: meta.default_year }), 'M');
    return { names, global, by: M.groupBy(rows, 'country_id'), defaultId: top[0].id, reporters: new Set(meta.countries.map(c => c.country_id)) };
  },
  filters(ctx) {
    const { meta, state, set, data: d } = ctx;
    const options = meta.countries.map(c => ({ value: c.country_id, label: place(c.country_name), keywords: `${c.country_iso} ${c.country_name}`, sub: c.include_in_global ? null : t('regional group') }))
      .sort((a, b) => (!!b.sub - !!a.sub) || a.label.localeCompare(b.label));
    return [S.key('c', combobox({ label: t('Country or territory'), options, value: current(state, d), onChange: c => set({ c }) })), S.yearFilter(ctx), S.categoryFilter(ctx)];
  },
  filterValue: (k, state, d) => k === 'c' ? current(state, d) : undefined,

  render({ data: d, meta, state, set }) {
    const id = current(state, d), y = state.y, info = meta.countries.find(c => c.country_id === id), name = place(info.country_name);
    const own = d.by.get(id) || [], all = M.filterRows(own, { cat: state.cat }), rows = M.filterRows(all, { year: y });
    const period = S.periodName(meta, y), label = S.catName(meta, state.cat);
    const title = h('h2', { class: 'entity' }, name);
    const aggregate = !info.include_in_global && notice(h('strong', {}, t('Regional group. ')), t`${name} reports as a single unit: these figures describe its trade with the rest of the world and are not added to global totals.`);

    const full = M.allPeriods(S.firstPeriod(meta), S.lastPeriod(meta));
    const series = S.flows().map(([f, l]) => ({ key: f, label: l, values: M.monthlySeries(all, f, full) }));
    const peak = Math.max(...series.flatMap(s => s.values.map(v => v.v || 0)));
    const inYear = f => S.highest(series.find(s => s.key === f).values.filter(d => Math.floor(d.p / 100) === y)), topM = inYear('M'), topX = topM ? null : inYear('X');
    const evolution = figure({
      name: t('Monthly trade'), title: topM ? t`In ${y}, imports were highest in ${MONTH_NAMES[topM.p % 100 - 1]}: ${usd(topM.v)}` : topX ? t`In ${y}, exports were highest in ${MONTH_NAMES[topX.p % 100 - 1]}: ${usd(topX.v)}` : t('Monthly trade'),
      sub: t`Monthly value, ${label}. A break in the line means no data`, legend: S.flows(), cls: 'wide',
      draw: lineChart({ series, fmt: v => usd(v, 2), axisFmt: v => usd(v, peak < 5 * 10 ** (3 * Math.floor(Math.log10(peak || 1) / 3)) ? 1 : 0), label: t`Monthly trade of ${name}`, bands: [{ from: y * 100 + 1, to: y * 100 + 12, label: S.isPartial(meta, y) ? t`${y}, partial` : String(y) }] }),
      table: {
        cols: [{ key: 'm', label: t('Month') }, { key: 'M', label: t('Imports (USD)'), num: 1, fmt: usdFull }, { key: 'X', label: t('Exports (USD)'), num: 1, fmt: usdFull }],
        rows: full.map((p, i) => ({ m: S.isoMonth(p), M: series[0].values[i].v, X: series[1].values[i].v })),
      },
    });

    const imp = M.total(rows, 'M'), exp = M.total(rows, 'X');
    if (imp == null && exp == null) {
      const years = [...new Set(all.filter(r => r.imports_usd != null || r.exports_usd != null).map(r => r.year))].sort((a, b) => b - a);
      const gap = emptyState(t`There is no ${y} data for ${S.inText(name)} in ${label}. This is a gap in the data, not zero trade.`,
        years.length > 0 && h('div', { class: 'row center' }, years.map(v => h('button', { type: 'button', class: 'btn', onclick: () => set({ y: v }) }, t`View ${v}`))));
      return [title, aggregate, gap, years.length > 0 && evolution];
    }

    const cm = M.comparable(rows, 'M'), cx = M.comparable(rows, 'X'), bal = M.balance(rows);
    const reported = { M: M.months(rows, 'M').size, X: M.months(rows, 'X').size };
    const span = n => n < 12 ? t`${n} of 12 months` : t('full year'), same = n => n < 12 ? t` (${n} matching months)` : '';
    const partnerName = p => p === id ? t`${name} (own origin)` : place(d.names.get(p)) || t`Partner ${p}`;
    const who = p => p === id ? partnerName(p) : S.inText(partnerName(p));

    const trade = bal == null
      ? { claim: imp == null ? t`It sells ${usd(exp)}; there is no import data` : exp == null ? t`It buys ${usd(imp)}; there is no export data` : t`It buys ${usd(imp)} and sells ${usd(exp)}`, support: t('The balance is not shown because imports and exports do not cover the same months.') }
      : { claim: bal < 0 ? t`It buys more than it sells: ${usd(-bal)} deficit` : t`It sells more than it buys: ${usd(bal)} surplus`, support: t`For every $100 it imports, it exports $${int(exp / imp * 100)}. This is trade between countries, not sales to consumers.` };
    const driver = cm.pct == null || state.cat !== 'all' ? null : meta.categories.map(c => { const r = M.comparable(M.filterRows(own, { year: y, cat: c.hs_code }), 'M'); return { name: t(c.product_category), diff: r.cur - r.prev }; })
      .filter(c => c.diff * (cm.cur - cm.prev) > 0).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))[0];
    const change = cm.pct == null && cx.pct == null
      ? { claim: t`Growth cannot be measured in ${y}`, support: t`There is no ${y - 1} data for the same months.` }
      : { claim: S.tradeClaim(cm.pct, cx.pct),
        support: [t`Against the same months of ${y - 1}${same(Math.min(cm.months || 12, cx.months || 12))}. `, driver ? t`${driver.name} contributed most to the change in imports (${driver.diff > 0 ? '+' : ''}${usd(driver.diff)}).` : ''] };
    /** Main supplier, compared with the previous year only when both cover the same months. */
    const supply = (c, prev) => {
      if (!c.count) return { claim: t('There is no supplier data'), support: t('The origin of its imports cannot be described for this selection.') };
      const main = c.ranked[0];
      return {
        claim: c.top1 > 50 ? t`${S.cap(who(main.id))} provides more than half of its imports: ${share(c.top1)}` : t`${S.cap(who(main.id))} is its main supplier, with ${share(c.top1)} of imports`,
        support: !prev ? t`It buys from ${int(c.count)} suppliers in total.` : prev.ranked[0].id === main.id ? t`In ${y - 1} it provided ${share(prev.top1)}.` : t`In ${y - 1} the main supplier was ${who(prev.ranked[0].id)}, with ${share(prev.top1)}.`,
        go: d.reporters.has(main.id) && main.id !== id ? [t`View ${partnerName(main.id)}`, () => set({ c: main.id })] : null,
      };
    };
    const story = h('div'), tell = third => story.replaceChildren(findings([trade, change, third]));
    tell({ claim: t('Looking for its main suppliers…') });

    const peers = M.filterRows(d.global, { year: y, cat: state.cat });
    const position = f => {
      const r = M.ranking(peers, f), i = r.findIndex(c => c.id === id);
      return { value: i < 0 ? NA : t`${i + 1} of ${r.length}`, ctx: i >= 0 ? t`${share(r[i].share)} of the reported total` : info.include_in_global ? t('No data for this period') : t('Regional groups are not ranked') };
    };
    const rankHint = t('Position by value among the countries with data for the selected period and category. Missing countries are not counted.');
    const strip = kpis([
      { label: t('Imports'), key: 'M', value: usd(imp), ctx: span(reported.M), hint: t('What this country declares it bought from other countries.') },
      { label: t('Exports'), key: 'X', value: usd(exp), ctx: span(reported.X), hint: t('What this country declares it sold to other countries.') },
      { label: t('Position among buyers'), ...position('M'), hint: rankHint },
      { label: t('Position among sellers'), ...position('X'), hint: rankHint },
    ]);

    const catTable = {
      cols: [{ key: 'name', label: t('Category') }, { key: 'M', label: t('Imports|short'), csv: t('Imports (USD)'), num: 1, fmt: v => usd(v) }, { key: 'gM', label: t('Growth|short'), csv: t('Import growth (%)'), num: 1, fmt: v => growth(v) }, { key: 'X', label: t('Exports|short'), csv: t('Exports (USD)'), num: 1, fmt: v => usd(v) }, { key: 'gX', label: t('Growth|short'), csv: t('Export growth (%)'), num: 1, fmt: v => growth(v) }, { key: 'bal', label: t('Balance'), csv: t('Balance (USD)'), num: 1, fmt: v => usd(v) }],
      rows: meta.categories.map(c => {
        const rs = M.filterRows(own, { year: y, cat: c.hs_code });
        return { name: t(c.product_category), code: c.hs_code, M: M.total(rs, 'M'), gM: M.comparable(rs, 'M').pct, X: M.total(rs, 'X'), gX: M.comparable(rs, 'X').pct, bal: M.balance(rs) };
      }),
    };
    const mainCat = [...catTable.rows].sort((a, b) => b.M - a.M)[0];
    const categories = figure({
      fold: true, name: t('Trade by category'), title: mainCat.M ? t`${mainCat.name} is its largest import category: ${usd(mainCat.M)}` : t('Trade by category'),
      sub: t`${period}, with change on ${y - 1}. Select a category to filter the page`,
      body: dataTable({ ...catTable, caption: t('Trade by category'), onRow: r => set({ cat: state.cat === r.code ? 'all' : r.code }), selected: r => r.code === state.cat }),
      table: catTable,
    });

    /* Bilateral records are fetched for this reporter only. */
    const partners = h('div', { class: 'cols' }), timeline = h('div', { class: 'stack' }), mismatch = h('div');
    const partnerFigure = (c, f) => {
      const list = c.ranked.map(r => ({ ...r, name: partnerName(r.id) }));
      return figure({
        name: f === 'M' ? t('Suppliers') : t('Destinations'),
        title: c.count > 3 ? (f === 'M' ? t`Three suppliers provide ${share(c.top3, 0)} of its imports` : t`Three destinations receive ${share(c.top3, 0)} of its exports`) : f === 'M' ? t('Who does it buy from?') : t('Where does it sell?'),
        sub: c.count > 5 ? t`The 5 largest of ${c.count}, ${period}` : period,
        chart: barList({
          flow: f, onClick: r => set({ c: r.id }), empty: t('No data for this selection.'),
          rows: list.slice(0, 5).map(r => {
            const open = d.reporters.has(r.id) && r.id !== id;
            return { id: r.id, label: r.name, value: r.value, text: usd(r.value), aux: share(r.share), static: !open, tip: tipRows(r.name, [[t('Value'), usd(r.value, 2)], [f === 'M' ? t('Share of imports') : t('Share of exports'), share(r.share, 2)]], open ? t('Select to open its own profile') : t('This country has no profile in the data')) };
          }),
        }),
        table: c.count > 0 && { cols: [{ key: 'name', label: t('Country') }, { key: 'value', label: t('Value (USD)'), num: 1, fmt: usdFull }, { key: 'share', label: t('Share (%)'), num: 1, fmt: v => share(v, 2) }], rows: list },
      });
    };
    const fill = async () => {
      partners.replaceChildren(h('section', { class: 'figure wide' }, loading(t`Loading suppliers and destinations of ${S.inText(name)}…`)));
      let tp;
      try { tp = await data.tradePartners(id); } catch (e) {
        if (!partners.isConnected) return;
        partners.replaceChildren(h('section', { class: 'figure wide' }, errorState(e.message, fill)));
        tell({ claim: t('Suppliers could not be loaded'), support: t('Use “Try again” below.') });
        return;
      }
      if (!partners.isConnected) return; // filters changed meanwhile
      const at = (flow, year) => M.concentration(M.partnerTotals(tp, { flow, year, cat: state.cat }));
      const sup = at('M', y), dst = at('X', y);
      const monthsOf = v => [...M.months(M.filterRows(all, { year: v }), 'M')].sort().join(), before = at('M', y - 1), prev = sup.count && before.count && monthsOf(y) === monthsOf(y - 1) ? before : null;
      tell(supply(sup, prev));
      partners.replaceChildren(partnerFigure(sup, 'M'), partnerFigure(dst, 'X'));
      const gap = imp && sup.total ? Math.abs(sup.total / imp - 1) * 100 : 0;
      mismatch.replaceChildren(...(gap > .5 ? [notice(h('strong', {}, t('The parts do not match the total. ')), t`Imports by supplier add up to ${usd(sup.total, 2)}, ${share(gap)} away from the declared total. Shares use the sum by supplier.`)] : []));

      const history = {
        cols: [{ key: 'y', label: t('Year'), fmt: (v, r) => `${v}${r.months && r.months < 12 ? ` (${t`${r.months} mo`})` : ''}` }, { key: 'sup', label: t('Top supplier') }, { key: 'top1', label: t('Top 1'), csv: t('Top supplier share (%)'), num: 1, fmt: v => share(v) }, { key: 'top3', label: t('Top 3'), csv: t('Top 3 share (%)'), num: 1, fmt: v => share(v) }, { key: 'hhi', label: t('HHI'), num: 1, fmt: int }, { key: 'count', label: t('Suppliers'), num: 1, fmt: int }],
        rows: meta.years.map(v => {
          const c = at('M', v);
          return { y: v, months: M.months(M.filterRows(all, { year: v }), 'M').size, sup: c.count ? partnerName(c.ranked[0].id) : null, top1: c.top1, top3: c.top3, hhi: c.hhi, count: c.count || null };
        }),
      };
      timeline.replaceChildren(figure({
        fold: true, name: t('Main supplier by year'), title: prev ? t`The main supplier went from ${share(prev.top1)} of imports in ${y - 1} to ${share(sup.top1)} in ${y}` : t('Main supplier by year'),
        sub: t`How much it depends on a few suppliers, ${label}`,
        body: dataTable({ ...history, caption: t('Main supplier by year'), selected: r => r.y === y }), table: history,
        note: [DEF.hhi, ' ', t('“Top 3” adds up the three largest suppliers. The list can include undefined areas and goods that originated in the country itself.')],
      }));
    };
    fill();
    return [title, aggregate, step(1), story, S.partialNotice(meta, y), step(2), strip, step(3), evolution, mismatch, partners,
      step(4), h('div', { class: 'folds' }, categories, timeline,
        info.include_in_global && h('p', {}, h('button', { type: 'button', class: 'link', onclick: () => set({ section: 'opportunities', m: id }) }, t`Compare ${S.inText(name)} with other markets`)))];
  },
};

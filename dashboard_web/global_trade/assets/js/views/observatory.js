import * as data from '../data.js';
import * as M from '../metrics.js';
import { t, place } from '../i18n.js';
import { h, figure, kpis, segmented, step, findings } from '../ui.js';
import { int, share, plural, dateText } from '../format.js';
import { lineChart, coverageMatrix } from '../charts.js';
import * as S from './shared.js';

// Plain-language reading of the limitations published by the pipeline. Unknown entries are shown as they come.
const EXPLAIN = {
  'Historical extraction is incomplete.': 'Some countries or years have not been downloaded yet. Totals will change as the extraction progresses.',
  'Reporting coverage varies across periods.': 'The group of countries that report is not the same every month, so raw totals of different years are not directly comparable.',
  'Missing values are not interpreted as zero.': 'An empty figure means nobody reported it. The dashboard shows N/A or a gap instead of assuming no trade.',
  'Some net weights are estimated by the source.': 'UN Comtrade estimates part of the weights. This dashboard analyses values in US dollars and does not use weights.',
  'Regional aggregates are excluded from global indicators.': 'The European Union can be consulted on its own, but adding it to its members would count the same trade twice.',
  'Trade values do not represent retail sales.': 'Customs values describe goods crossing borders. They exclude domestic production, margins and consumer prices.',
  'Supplier concentration requires additional validation.': 'Top supplier share, Top 3 and HHI are calculated from the available partner records, and the method is still being reviewed.',
  'Historical HS classification comparability requires review.': 'Product codes are revised periodically, so small breaks between years could come from reclassification.',
};

export default {
  name: 'Data Observatory',
  question: 'How reliable and complete is the information shown here?',
  async load() {
    const [q, rows] = await Promise.all([data.quality(), data.globalRows()]);
    return { q, rows };
  },

  render({ data: { q, rows }, meta, state, set }) {
    const k = q.quality_metrics, rec = q.reconciliation, ref = q.referential_integrity, cov = q.monthly_coverage;
    const first = S.firstPeriod(meta), last = S.lastPeriod(meta), full = S.lastFullYear(meta), periods = M.allPeriods(first, last);
    const ents = meta.countries.filter(c => c.include_in_global);
    const strip = kpis([
      { label: t('Countries with data'), value: int(ents.length), ctx: t('plus the European Union as a group') },
      { label: t('Period covered'), value: plural(periods.length, t('month'), t('months')), ctx: t`${S.monthYear(first)} to ${S.monthYear(last)}` },
      { label: t('Records reviewed'), value: int(k.total_records), ctx: t`Updated on ${dateText(q.generated_at)}` },
    ]);

    const check = (ok, title, value, text) => h('li', { class: ok ? 'ok' : 'watch' }, h('span', { class: 'badge' }, ok ? t('✓ Passed') : t('! Be aware')), h('h4', {}, title), h('b', {}, value), h('p', {}, text));
    const results = [k.duplicate_records === 0, ref.orphan_records === 0, rec.discrepant_groups === 0, k.missing_trade_values === 0 && k.negative_trade_values === 0, k.missing_weights === 0, k.estimated_weights === 0];
    const checks = figure({
      fold: true, name: t('Quality checks'), title: t`The data passes ${results.filter(Boolean).length} of ${results.length} automatic checks`, sub: t('What was reviewed and what to be aware of'),
      chart: h('ul', { class: 'checks' },
        check(k.duplicate_records === 0, t('Duplicates'), int(k.duplicate_records), t`Repeated records found among ${int(k.total_records)}.`),
        check(ref.orphan_records === 0, t('Referential integrity'), share(ref.referential_integrity_pct, 0), t`${int(ref.orphan_records)} records point to a country, product or date that does not exist in the model.`),
        check(rec.discrepant_groups === 0, t('Trade reconciliation'), share(rec.reconciliation_pct, 2), t`Partner records add up to the declared world total in ${int(rec.reconciled_groups)} of ${int(rec.reconciliation_groups)} groups. ${int(rec.discrepant_groups)} do not match.`),
        check(k.missing_trade_values === 0 && k.negative_trade_values === 0, t('Trade values'), int(k.missing_trade_values), t`Records without a value. Negative values found: ${int(k.negative_trade_values)}.`),
        check(k.missing_weights === 0, t('Missing weights'), int(k.missing_weights), t`${share(k.missing_weights / k.total_records * 100, 2)} of records have no net weight. Weights are not used in this dashboard.`),
        check(k.estimated_weights === 0, t('Estimated weights'), share(k.estimated_weights_pct), t`${int(k.estimated_weights)} net weights were estimated by the source instead of reported.`)) });

    const val = (f, c) => ({ key: f, label: f === 'M' ? t('Imports') : t('Exports'), values: cov.map(r => ({ p: Number(r.date.slice(0, 7).replace('-', '')), v: r[c] })) });
    const series = [val('M', 'import_reporting_entities'), val('X', 'export_reporting_entities')];
    const closing = series[0].values.find(d => d.p === full * 100 + 12), latest = series[0].values.at(-1);
    const filling = last > full * 100 + 12 && closing && { claim: t`${closing.v} countries have data for ${S.monthYear(closing.p)}, but only ${latest.v} for ${S.monthYear(latest.p)}` };
    const coverage = figure({
      name: t('Countries with data each month'), title: filling ? filling.claim : t('Countries with data each month'), sub: t('Countries with at least one record'), legend: S.flows(), cls: 'wide',
      draw: lineChart({ series, fmt: int, label: t('Countries with data each month'), height: 240, bands: [{ from: (full + 1) * 100 + 1, to: last, label: t`${full + 1}, partial`, cls: 'partial' }] }),
      table: { cols: [{ key: 'm', label: t('Month') }, { key: 'M', label: t('Countries, imports'), num: 1 }, { key: 'X', label: t('Countries, exports'), num: 1 }], rows: cov.map(r => ({ m: r.date.slice(0, 7), M: r.import_reporting_entities, X: r.export_reporting_entities })) },
    });

    const idx = new Map(periods.map((p, i) => [p, i])), by = M.groupBy(rows, 'country_id');
    const grid = ents.map(c => {
      const cells = Array(periods.length).fill(0);
      for (const r of by.get(c.country_id) || []) cells[idx.get(r.period)] |= (r.imports_usd != null ? 1 : 0) | (r.exports_usd != null ? 2 : 0);
      const closed = cells.slice(0, idx.get(full * 100 + 12) + 1);
      return { id: c.country_id, name: place(c.country_name), cells, gaps: closed.filter(v => !(v & 1)).length };
    }).sort((a, b) => a.name.localeCompare(b.name));
    const shown = state.cov === 'all' ? grid : grid.filter(e => e.gaps), withGaps = grid.filter(e => e.gaps).length;
    const matrix = figure({
      name: t('Data gaps by country'), title: t`${withGaps} of ${grid.length} countries have at least one month missing`, cls: 'wide scroll',
      sub: t`Imports between ${Math.floor(first / 100)} and ${full}. Select a row to open its profile`,
      controls: h('div', { class: 'row' },
        segmented({ label: t('Show'), value: state.cov, onChange: v => set({ cov: v }), options: [{ value: 'gaps', label: t('With gaps') }, { value: 'all', label: t('All countries') }] }),
        h('div', { class: 'scale' }, [['c3', t('Imports and exports')], ['c1', t('Imports only')], ['c2', t('Exports only')], ['c0', t('No data')]].map(([c, text]) => h('span', {}, h('i', { class: `swatch cov ${c}` }), text)))),
      draw: coverageMatrix({ rows: shown, periods, onSelect: id => set({ section: 'country', c: id }) }),
      table: { cols: [{ key: 'name', label: t('Country') }, ...meta.years.map(y => ({ key: `y${y}`, label: t`${y} import months`, num: 1 }))], rows: shown.map(e => ({ name: e.name, ...Object.fromEntries(meta.years.map(y => [`y${y}`, e.cells.filter((v, i) => Math.floor(periods[i] / 100) === y && (v & 1)).length])) })) },
    });

    const list = (title, sub, items) => figure({ fold: true, title, sub, chart: h('dl', { class: 'defs' }, items.map(([name, p]) => [h('dt', {}, name), h('dd', {}, p)])) });
    const limits = list(t('What should I keep in mind?'), t('Known limits of this data'), q.limitations.map(s => [t(s).replace(/\.$/, ''), EXPLAIN[s] ? t(EXPLAIN[s]) : '']));
    const method = list(t('How are the figures calculated?'), t('Definitions and method'), [
      [t('Value'), t('Sum of the values each entity declares for world trade. World totals and partner records are never added together.')],
      [t('Change on a year earlier'), t('Each country, category and month is compared with the same month one year earlier, only when both exist. Growth rates are never averaged.')],
      [t('Yearly growth, 2 years'), t('Average yearly growth between two complete years (CAGR). Empty when either one is incomplete.')],
      [t('Trade balance'), t('Exports minus imports, shown only when both flows cover the same months.')],
      [t('Concentration (under validation)'), t('Partner values are first added up for the selected period and category; shares, Top 3 and HHI are then calculated from those sums.')],
      [t('Same group of countries'), t`Only series with a value in every month of ${full - 1} and ${full}. It isolates trade changes from coverage changes.`],
      [t('Market groups'), t('Quartile and median cut-offs within the selected year and category. They are filters, not scores.')],
      [t('Products'), t`Six HS headings: ${meta.categories.map(c => `${c.hs_code} ${t(c.product_category)}`).join(', ')}.`],
    ]);
    /* Findings */
    const clean = k.duplicate_records === 0 && ref.orphan_records === 0;
    const gapsIn = meta.years.filter(v => v <= full).map(v => ({ v, list: M.missingEntities(rows, v) })).filter(g => g.list.length);
    const worst = gapsIn.flatMap(g => g.list.map(e => ({ ...e, v: g.v }))).sort((a, b) => b.value - a.value)[0];
    return [step(1), findings([
      { claim: clean ? t('The available figures are consistent') : t('Some records need review'), support: t`${int(k.duplicate_records)} duplicates, and ${share(rec.reconciliation_pct, 2)} of totals match the sum of their parts.` },
      worst && { claim: t`Some large countries are missing, such as ${S.inText(place(worst.name))} in ${worst.v}`,
        support: gapsIn.map((g, i) => [i ? ' ' : '', t`${g.v}: no data for ${S.listText([...g.list.slice(0, 3).map(e => S.inText(place(e.name))), ...(g.list.length > 3 ? [t`${g.list.length - 3} more`] : [])])}.`]) },
      filling && { claim: t`${full + 1} is still being filled in`, support: t('Do not compare its totals with full years. Comparisons within one country are safer than totals across countries.') },
    ]), step(2), strip, step(3), coverage, matrix, step(4), h('div', { class: 'folds' }, checks, limits, method)];
  },
};

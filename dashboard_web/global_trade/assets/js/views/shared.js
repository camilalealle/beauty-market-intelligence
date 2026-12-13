// Pieces reused by more than one section.
import { t, place, lang } from '../i18n.js';
import { select, segmented, tipRows, notice, h, figure, barList } from '../ui.js';
import { usd, usdFull, growth, share, flowName, MONTHS, MONTH_NAMES } from '../format.js';
import { allPeriods, fixedPanel, monthlySeries, filterRows } from '../metrics.js';
import { lineChart } from '../charts.js';

export const flows = () => [['M', t('Imports')], ['X', t('Exports')]];
export const key = (k, el) => { el.key = k; return el; };

/* Period helpers. A year is complete only when the dataset reaches its December. */
const toPeriod = s => Number(s.slice(0, 7).replace('-', ''));
export const lastPeriod = meta => toPeriod(meta.coverage.last_period);
export const firstPeriod = meta => toPeriod(meta.coverage.first_period);
export const lastFullYear = meta => { const p = lastPeriod(meta); return Math.floor(p / 100) - (p % 100 === 12 ? 0 : 1); };
export const isPartial = (meta, y) => y > lastFullYear(meta);
export const periodName = (meta, y) => isPartial(meta, y) ? t`${y} to date` : String(y);
export const monthSpan = (meta, y) => isPartial(meta, y) ? t`Jan–${MONTHS[lastPeriod(meta) % 100 - 1]}, partial` : t('full year');
export const isoMonth = p => `${Math.floor(p / 100)}-${String(p % 100).padStart(2, '0')}`;

export const yearFilter = ({ meta, state, set }) => key('y', segmented({
  label: t('Year'), value: state.y, onChange: y => set({ y }),
  options: meta.years.map(y => ({ value: y, label: String(y), sub: isPartial(meta, y) ? t('partial') : null })),
}));
export const categoryFilter = ({ meta, state, set }, withAll = true) => key('cat', select({
  label: t('Category'), value: state.cat, onChange: cat => set({ cat }),
  options: [...(withAll ? [{ value: 'all', label: t('All six categories') }] : []), ...meta.categories.map(c => ({ value: c.hs_code, label: t(c.product_category) }))],
}));
export const flowFilter = ({ state, set }) => key('flow', segmented({
  label: t('Direction'), value: state.flow, onChange: flow => set({ flow }),
  options: [{ value: 'M', label: t('Imports'), cls: 'is-M' }, { value: 'X', label: t('Exports'), cls: 'is-X' }],
}));
export const catName = (meta, cat) => cat === 'all' ? t('all six categories') : t(meta.categories.find(c => c.hs_code === cat).product_category);

export const partialNotice = (meta, y) => isPartial(meta, y) && notice(h('strong', {}, t`${y} is incomplete. `),
  t`Data reaches ${MONTH_NAMES[lastPeriod(meta) % 100 - 1]} at most and many countries have reported fewer months, so do not compare these totals with full years.`);

/* Sentence helpers for the findings. */
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
/** Country name inside an English sentence: "the USA", "the Netherlands". */
export const inText = name => lang === 'en' && /^(USA|United|Netherlands|Philippines|Bahamas|Maldives|Dominican Rep|Central African Rep|European Union)/.test(name) ? `the ${name}` : name;
export const listText = names => new Intl.ListFormat(lang === 'es' ? 'es' : 'en-GB').format(names);
export const monthYear = p => t`${MONTH_NAMES[p % 100 - 1]} ${Math.floor(p / 100)}`;
/** "grew 7.5%", "fell 3.1%": always follows a plural subject (imports, exports). */
export const moved = v => v == null ? t('cannot be compared') : Number(v.toFixed(1)) === 0 ? t('were unchanged') : v > 0 ? t`grew ${share(v)}` : t`fell ${share(-v)}`;
export const tradeClaim = (m, x) => {
  const up = v => v != null && Math.abs(v) >= .05 ? Math.sign(v) : 0;
  if (up(m) && up(m) === up(x)) return m > 0 ? t`Imports grew ${share(m)} and exports ${share(x)}` : t`Imports fell ${share(-m)} and exports ${share(-x)}`;
  return t`Imports ${moved(m)} and exports ${moved(x)}`;
};
export const highest = values => values.reduce((m, d) => d.v != null && (!m || d.v > m.v) ? d : m, null);

/** Trend of trade, either for a fixed group of countries or for everything reported. */
export function trend({ rows, meta, state, set, flow = 'M' }) {
  const full = lastFullYear(meta), name = t('Monthly trade');
  const basis = state.basis || ([full - 1, full].includes(state.y) ? 'panel' : 'all');
  const periods = basis === 'panel' ? allPeriods((full - 1) * 100 + 1, full * 100 + 12) : allPeriods(firstPeriod(meta), lastPeriod(meta));
  const scoped = filterRows(rows, { cat: state.cat }), panels = {};
  const series = flows().map(([f, label]) => {
    const p = basis === 'panel' ? fixedPanel(scoped, f, periods) : { rows: scoped };
    panels[f] = p.entities;
    return { key: f, label, values: monthlySeries(p.rows, f, periods) };
  });
  const peak = Math.max(...series.flatMap(s => s.values.map(d => d.v || 0)));
  const main = series.find(s => s.key === flow).values, top = highest(main), most = Math.max(...main.map(d => d.n));
  return {
    name,
    title: !top ? name : basis === 'panel' ? t`In ${monthYear(top.p)}, ${flowName(flow)} reached their highest value: ${usd(top.v)}`
      : t`The number of countries with data changes: ${most} at the peak, ${main.at(-1).n} in the latest month`,
    sub: basis === 'panel' ? t`Monthly value for the same group of countries, ${full - 1}–${full}` : t('Monthly value of everything reported. Do not read jumps between years as growth or decline'),
    legend: flows(),
    controls: segmented({
      label: t('Countries'), value: basis, onChange: b => set({ basis: b }),
      options: [{ value: 'panel', label: t('Same group') }, { value: 'all', label: t('All available') }],
    }),
    draw: lineChart({
      series, fmt: v => usd(v, 2), axisFmt: v => usd(v, peak < 5e9 ? 1 : 0), label: name, height: 290, unitN: t('Countries with data'),
      bands: basis === 'all' ? [{ from: (full + 1) * 100 + 1, to: lastPeriod(meta), label: t`${full + 1}, partial`, cls: 'partial' }] : [],
    }),
    note: basis === 'panel'
      ? t`Only countries and categories with data in all 24 months are included (${panels.M} countries for imports, ${panels.X} for exports), so movements reflect trade and not changes in who reports.`
      : t`Some large countries are missing in certain years, and after ${full} fewer countries report each month. Use “Same group” to read the trend.`,
    table: {
      cols: [{ key: 'm', label: t('Month') }, { key: 'M', label: t('Imports (USD)'), num: 1, fmt: usdFull }, { key: 'nM', label: t('Countries, imports'), num: 1 }, { key: 'X', label: t('Exports (USD)'), num: 1, fmt: usdFull }, { key: 'nX', label: t('Countries, exports'), num: 1 }],
      rows: periods.map((p, i) => ({ m: isoMonth(p), M: series[0].values[i].v, nM: series[0].values[i].n, X: series[1].values[i].v, nX: series[1].values[i].n })),
    },
  };
}

const rankingTable = list => ({
  cols: [{ key: 'name', label: t('Country') }, { key: 'value', label: t('Value (USD)'), num: 1, fmt: usdFull }, { key: 'share', label: t('Share of total (%)'), num: 1, fmt: v => share(v) }, { key: 'growth', label: t('Change on a year earlier (%)'), num: 1, fmt: v => growth(v) }, { key: 'months', label: t('Months with data'), num: 1 }],
  rows: list,
});
export const rankingData = ranking => rankingTable(ranking.map(r => ({ ...r, name: place(r.name) })));

/** Largest buyers or sellers. The title states how much of the total they concentrate. */
export function rankCard(ranking, { flow, y, meta, set, limit = 5 }) {
  const list = ranking.map(r => ({ ...r, name: place(r.name) })), top = list.slice(0, limit), name = flow === 'M' ? t('Largest buyers') : t('Largest sellers');
  const sum = share(top.reduce((s, r) => s + r.share, 0), 0);
  return figure({
    name, title: list.length <= limit ? name : flow === 'M' ? t`${limit} countries buy ${sum} of reported imports` : t`${limit} countries sell ${sum} of reported exports`,
    sub: list.some(r => r.growth != null) ? t`Value in ${periodName(meta, y)} and change on ${y - 1}` : t`Value in ${periodName(meta, y)}`,
    chart: barList({
      flow, onClick: r => set({ section: 'country', c: r.id }),
      rows: top.map(r => ({
        id: r.id, label: r.name, value: r.value, text: usd(r.value), aux: r.growth == null ? '' : growth(r.growth), tag: r.months < 12 ? t`${r.months} mo` : null,
        tip: tipRows(r.name, [[flow === 'X' ? t('Exports') : t('Imports'), usd(r.value, 2)], [t('Share of total'), share(r.share)], [t('Change on a year earlier'), growth(r.growth)], [t('Months with data'), t`${r.months} of 12`]], t('Select to open its profile')),
      })),
    }),
    table: rankingTable(list),
  });
}

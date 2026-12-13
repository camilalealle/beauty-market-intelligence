// The dashboard views: one per tab. Each returns its title, its context line and its panels.
import { t, place, lang } from './i18n.js';
import { h, figure, responsive, tipRows, emptyState, segmented, combobox, dataTable, about, loading, errorState, hideTip } from './ui.js';
import { usd, usdFull, growth, share, int, MONTHS, MONTH_NAMES } from './format.js';
import { trendChart, growthColumns, miniColumns, countColumns, spark, worldMap, bumpChart, bubbleChart, dumbbell, treemap, sankey, shareBars } from './viz.js';
import { partnerFile } from './data.js';

/** Tabs and the filters that each one uses. */
export const TABS = [
  ['overview', 'Overview', ['f']], ['evolution', 'Evolution', ['unit']], ['countries', 'Countries', ['y', 'f', 'c']], ['growth', 'Growth', ['y', 'basis', 'f']],
  ['flows', 'Trade flows', ['y', 'n', 'c']], ['categories', 'Categories', ['y', 'f']], ['data', 'Data and method', ['y']],
];
const MINIMUM = 1e8; // smallest market drawn in the growth chart; the table lists all of them
const FLOWS = () => [['M', t('Imports')], ['X', t('Exports')]];
const FLOW = f => f === 'M' ? t('Imports') : t('Exports');
const gain = v => `${v > 0 ? '+' : ''}${usd(v)}`;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
/** Country name inside a sentence: English needs "the USA", "the Netherlands". */
const say = name => { const n = place(name); return lang === 'en' && /^(USA|United|Netherlands|Philippines|Dominican Rep)/.test(n) ? `the ${n}` : n; };
const listText = names => new Intl.ListFormat(lang === 'es' ? 'es' : 'en-GB').format(names);
const round = n => Number(n.toFixed(1)); // colour follows the printed value

/** Years offered by each tab: growth needs a previous year, and the partial year is only valid where equivalent months are compared. */
// "All years" is offered only where a sum of dollars or a count is valid: rankings and routes add the complete years, coverage counts years.
// Categories have no such option: each year compares a different group of countries, so their values cannot be added.
export const ALL = 'all';
export const RANKED = ['countries', 'flows']; // tabs that rank the partial year by value, over its first months
export const yearsOf = (m, tab) => ({ growth: [...m.years.slice(1), m.partial], categories: [...m.years.slice(1), m.partial], data: [...m.years, m.partial, ALL], countries: [...m.years, m.partial, ALL], flows: [...m.years, m.partial, ALL] })[tab] || m.years;
export const clampYear = (m, tab, y) => { const list = yearsOf(m, tab); return list.includes(y) ? y : y === ALL || y > list[0] ? m.full : list[0]; };
const period = (m, y) => y === ALL ? `${m.first.year}–${m.full}` : y === m.partial ? `${cutoff(m)} ${y}` : String(y);
const cutoff = m => `${MONTHS[0]}–${MONTHS[m.span - 1]}`; // months of the partial year compared in rankings and routes
/** Why a country has no value: not complete in every year, not in every month of the partial period, or not twelve months. */
const lacking = (m, y) => y === ALL ? t('Not complete in every year') : y === m.partial ? t`Not every month of ${period(m, y)}` : t`No full-year data for ${y}`;
const rankingOf = (m, y, f) => y === ALL ? m.cumulative(f) : m.ranking(y, f);
const months = m => `${MONTHS[0]}–${MONTHS[m.meta.end_period % 100 - 1]}`;

export function controls(m, tab, set) {
  const make = {
    y: () => segmented({ label: t('Year'), onChange: y => set({ y }), options: yearsOf(m, tab).map(y => y === ALL
      ? { value: y, label: t('All years'), sub: tab === 'data' ? `${m.first.year}–${m.partial}` : period(m, y) }
      : { value: y, label: String(y), sub: y === m.partial ? t`${RANKED.includes(tab) ? cutoff(m) : months(m)}, partial` : null }) }),
    f: () => segmented({ label: t('Direction'), onChange: f => set({ f }), options: FLOWS().map(([value, label]) => ({ value, label, cls: `is-${value}` })) }),
    basis: () => segmented({ label: t('Compare with'), onChange: basis => set({ basis }), options: [{ value: 'prev', label: t('Previous year') }, { value: 'start', label: String(m.first.year) }] }),
    unit: () => segmented({ label: t('Trend in'), onChange: unit => set({ unit }), options: [{ value: 'usd', label: t('US dollars') }, { value: 'index', label: t`Index, ${m.first.year} = 100` }] }),
    n: () => segmented({ label: t('Routes shown'), onChange: n => set({ n }), options: [10, 20, 40].map(n => ({ value: n, label: String(n) })) }),
    c: () => combobox({
      label: t('Country'), onChange: c => set({ c }),
      options: [{ value: 0, label: tab === 'flows' ? t('All countries') : t('Largest of the year') }, ...[...m.places].map(([value, name]) => ({ value, label: place(name), keywords: name })).sort((a, b) => a.label.localeCompare(b.label, lang))],
    }),
  };
  return Object.fromEntries(TABS.find(([id]) => id === tab)[2].map(k => [k, make[k]()]));
}
export const view = (m, state, act) => VIEWS[state.tab](m, state, act);

/* Shared pieces -------------------------------------------------------------------------------- */
const canvas = (draw, cls = '') => { const host = h('div', { class: `chart ${cls}` }); responsive(host, draw); return host; };
const board = (cls, ...panels) => h('div', { class: `board ${cls}` }, panels);
const scale = (steps, none) => h('div', { class: 'scale' }, steps.map(([cls, label]) => h('span', {}, h('i', { class: `swatch ${cls}` }), label)), none && h('span', {}, h('i', { class: 'swatch none' }), none));
const stat = ({ key = '', label, value, ctx, draw }) => h('div', { class: `stat ${key}` }, h('dt', {}, label), h('dd', { class: 'big' }, value), h('dd', { class: 'ctx' }, ctx), draw && h('dd', {}, canvas(draw)));

const VALUE_BREAKS = [1e7, 1e8, 5e8, 2e9, 5e9], TOTAL_BREAKS = [5e7, 5e8, 3e9, 1e10, 3e10]; // the second set for sums over all the complete years
const step = (breaks, v) => breaks.filter(b => v >= b).length;
const breaksOf = y => y === ALL ? TOTAL_BREAKS : VALUE_BREAKS;
const valueCls = (f, v, y) => `seq-${f}-${step(breaksOf(y), v)}`;
const valueScale = (f, y, none) => scale([[`seq-${f}-0`, `< ${usd(breaksOf(y)[0], 0)}`], ...breaksOf(y).map((b, i) => [`seq-${f}-${i + 1}`, `${usd(b, 0)}+`])], none || (y === ALL ? t('Not complete in every year') : t('No full-year data')));
/** Growth uses the hue of the direction; decreases are grey, always next to their sign. */
const rateCls = (f, v, breaks) => { const n = v == null ? null : round(v); return n == null ? 'none' : n < 0 ? (n <= -10 ? 'dn-2' : 'dn-1') : `seq-${f}-${1 + step(breaks, n)}`; };
const rateScale = (f, breaks) => scale([['dn-2', t('−10% or less')], ['dn-1', t('Decrease')], [`seq-${f}-1`, `0–${breaks[0]}%`], ...breaks.map((b, i) => [`seq-${f}-${i + 2}`, breaks[i + 1] ? `${b}–${breaks[i + 1]}%` : `${b}%+`])]);

const totalsTable = m => {
  const yoy = (f, i) => i ? (m.steady[i][f] / m.steady[i - 1][f] - 1) * 100 : null;
  return {
    cols: [{ key: 'year', label: t('Year') }, { key: 'imports_usd', label: t('Imports (USD)'), num: 1, fmt: usdFull }, { key: 'gm', label: t('Import growth (%)'), num: 1, fmt: v => growth(v) }, { key: 'exports_usd', label: t('Exports (USD)'), num: 1, fmt: usdFull }, { key: 'gx', label: t('Export growth (%)'), num: 1, fmt: v => growth(v) }],
    rows: m.steady.map((r, i) => ({ ...r, gm: yoy('imports_usd', i), gx: yoy('exports_usd', i) })),
  };
};
function trend(m, unit, height) {
  const index = unit === 'index', val = k => m.steady.map(r => index ? r[k] / m.first[k] * 100 : r[k]), fmt = v => index ? v.toFixed(0) : usd(v), rows = totalsTable(m).rows;
  return figure({
    name: t('Annual trade, 2020–2025'), title: t('Annual trade, 2020–2025'), sub: t`Same ${m.last.comparable_countries} countries every year, ${index ? t`index, ${m.first.year} = 100` : t('current US dollars')}`, legend: FLOWS(),
    draw: trendChart({
      label: t('Annual trade, 2020–2025'), years: m.years, zero: !index, fmt, axisFmt: v => index ? v.toFixed(0) : usd(v, 0), height,
      series: [{ key: 'X', values: val('exports_usd') }, { key: 'M', values: val('imports_usd') }],
      tip: i => tipRows(String(m.years[i]), [[t('Exports'), `${usd(rows[i].exports_usd)}${i ? ` (${growth(rows[i].gx)})` : ''}`, 'X'], [t('Imports'), `${usd(rows[i].imports_usd)}${i ? ` (${growth(rows[i].gm)})` : ''}`, 'M']]),
    }),
    table: totalsTable(m),
    note: [t`Only the ${m.last.comparable_countries} countries with complete data in every year are included, so changes in who reports do not affect the trend.`, ' ', t`${m.partial} is not part of this line because the year is not complete.`, ' ',
      t`Values are not adjusted for inflation. Imports and exports do not match because each country values and reports its own trade.`],
  });
}
function yearly(m, height) {
  const rows = m.annual.map(r => ({ ...r, M: r.imports_yoy_pct, X: r.exports_yoy_pct, partial: r.year === m.partial }));
  return figure({
    name: t('Comparable annual growth'), title: t('Comparable annual growth'), sub: t`${rows[0].year}–${m.partial}, in %. Each year uses the same countries and months as the year before`, legend: FLOWS(),
    draw: growthColumns({
      label: t('Comparable annual growth'), rows, fmt: v => growth(v).replace(/[+%]/g, ''), axisFmt: v => share(v, 0), partialLabel: [cap(months(m)), t('partial')], height,
      tip: d => tipRows(d.partial ? `${d.year} (${months(m)})` : String(d.year), [[t('Imports'), growth(d.M), 'M'], [t('Countries compared'), String(d.comparable_importers)], [t('Exports'), growth(d.X), 'X'], [t('Countries compared'), String(d.comparable_exporters)]],
        d.partial ? t`Against the same months of ${d.year - 1}` : null),
    }),
    table: {
      cols: [{ key: 'label', label: t('Year') }, { key: 'M', label: t('Import growth (%)'), num: 1, fmt: v => growth(v) }, { key: 'comparable_importers', label: t('Countries compared, imports'), num: 1 }, { key: 'X', label: t('Export growth (%)'), num: 1, fmt: v => growth(v) }, { key: 'comparable_exporters', label: t('Countries compared, exports'), num: 1 }],
      rows: rows.map(r => ({ ...r, label: r.partial ? `${r.year} (${months(m)})` : String(r.year) })),
    },
    note: [t('The group of countries changes from year to year, so these rates should not be chained together.'), ' ', t`${m.partial} covers up to ${MONTH_NAMES[m.meta.end_period % 100 - 1]}: each country is compared only in the months it has reported in both years.`],
  });
}
const changeTip = (r, more = [], note) => tipRows(r.label, [[t('Before'), usd(r.before, 2)], [t('Now'), usd(r.now, 2)], [t('Change'), `${gain(r.gain)} (${growth(r.pct)})`], ...more], note);
/** Countries that are missing because of their data, named so that their absence is not read as lower trade. */
const missing = (m, y, f) => {
  if (y === ALL) { const out = m.outside(f); return out.length ? h('p', { class: 'flag' }, h('b', {}, t`Not in the ${period(m, y)} total:`), ' ', t`${listText(out.slice(0, 4).map(r => place(r.name)))}. They lack twelve months of data in at least one year, so they are left out instead of being added over fewer years.`) : null; }
  const gone = m.absent(y); return gone.length ? h('p', { class: 'flag' }, h('b', {}, t`No full ${period(m, y)} data:`), ' ', t`${listText(gone.slice(0, 3).map(r => place(r.name)))}. This is a gap in reporting, not a drop in trade.`) : null;
};
const sumNote = (m, n) => t`Sum of current dollars ${m.first.year}–${m.full}, not adjusted for inflation; ${m.partial} is not included. Only the ${n} countries with twelve months of data in every year are ranked, so the total does not cover every country.`;
function valueMap(m, { y, f }, act, { zoomKey, ratio, maxHeight, selected }) {
  const list = rankingOf(m, y, f), values = new Map(list.map(r => [r.id, { ...r, cls: valueCls(f, r.value, y) }]));
  return worldMap({
    topo: m.topo, values, selected, zoomKey, ratio, maxHeight, label: t`World map: ${FLOW(f)}, ${period(m, y)}`, onSelect: id => act.go('countries', { c: id, y }),
    tip: (v, name) => v ? tipRows(place(v.name), [[FLOW(f), usd(v.value, 2), f], [t('Position'), `${v.rank} / ${list.length}`], [t('Share'), share(v.share)]], t('Select to see its profile'))
      : tipRows(place(name), [], y === ALL ? t`Not twelve months of data in every year, ${period(m, y)}` : lacking(m, y)),
  });
}

/* Views ------------------------------------------------------------------------------------------ */
const VIEWS = {
  /* Always the latest complete year; the direction only changes the map. */
  overview(m, { f }, act) {
    const y = m.full, d = m.toDate, buyer = m.ranking(y, 'M')[0], seller = m.ranking(y, 'X')[0], top = m.pairs(y)[0], fast = m.fastest(y, 'M'), up = m.movers(y, 'X')[0];
    const line = k => spark({ label: t('Annual trade, 2020–2025'), height: 52, series: [{ key: k === 'imports_usd' ? 'M' : 'X', values: m.steady.map(r => r[k]) }] });
    const answers = [
      ['countries', { f: 'M', c: 0 }, t('Largest importer'), place(buyer.name), usd(buyer.value)], ['countries', { f: 'X', c: 0 }, t('Largest exporter'), place(seller.name), usd(seller.value)],
      ['growth', { f: 'X', basis: 'prev' }, t('Largest export increase'), place(up.name), gain(up.gain)], ['flows', { c: 0 }, t('Largest trade route'), `${place(top.fromName)} → ${place(top.toName)}`, usd(top.value)],
      ['categories', { f: 'M' }, t('Fastest category in imports'), t(fast.name), growth(fast.pct)],
    ];
    return {
      title: t`Beauty trade: imports up ${share(m.total('M'), 0)} since ${m.first.year}`, sub: t('International trade in cosmetics and personal care products'), night: true,
      hero: h('div', { class: 'hero' },
        h('dl', { class: 'stats' },
          stat({ key: 'M', label: t`Imports ${y}, constant sample of ${m.last.comparable_countries} reporters`, value: usd(m.last.imports_usd), ctx: t`${growth(m.total('M'), 0)} since ${m.first.year}. Not the world total`, draw: line('imports_usd') }),
          stat({ key: 'X', label: t`Exports ${y}, constant sample of ${m.last.comparable_countries} reporters`, value: usd(m.last.exports_usd), ctx: t`${growth(m.total('X'), 0)} since ${m.first.year}. Not the world total`, draw: line('exports_usd') }),
          h('div', { class: 'stat now' }, h('dt', {}, t`${m.partial} so far, against the same months of ${m.partial - 1}`), h('dd', { class: 'duo' }, [['M', t('Imports'), d.imports_yoy_pct], ['X', t('Exports'), d.exports_yoy_pct]].map(([k, l, v]) => h('span', { class: k }, h('b', {}, growth(v)), l))))),
        h('div', { class: 'stage' }, canvas(valueMap(m, { y, f }, act, { zoomKey: 'hero', ratio: .47, maxHeight: 560 }), 'mapbox'), h('div', { class: 'under' }, h('p', { class: 'map-title' }, t`${FLOW(f)} by country, ${y}`), valueScale(f, y)), missing(m, y, f)),
        h('ol', { class: 'answers' }, answers.map(([tab, patch, label, who, value]) => h('li', {}, h('button', { type: 'button', onclick: () => act.go(tab, { y, ...patch }) }, h('small', {}, label), h('strong', {}, who), h('b', {}, value)))))),
      body: board('three', trend(m, 'usd', 340), yearly(m, 340), categoryMap(m, { y, f: 'M' }, 340, () => act.go('categories', { y, f: 'M' }))),
    };
  },

  evolution(m, { unit }) {
    const d = m.toDate;
    return {
      title: t`Imports grew ${share(m.total('M'), 0)} and exports ${share(m.total('X'), 0)} from ${m.first.year} to ${m.last.year}`, sub: t`Same ${m.last.comparable_countries} countries, in current US dollars`,
      body: [
        h('dl', { class: 'strip' },
          stat({ key: 'M', label: t`Imports ${m.last.year}`, value: usd(m.last.imports_usd), ctx: t`${usd(m.first.imports_usd)} in ${m.first.year}` }),
          stat({ key: 'X', label: t`Exports ${m.last.year}`, value: usd(m.last.exports_usd), ctx: t`${usd(m.first.exports_usd)} in ${m.first.year}` }),
          stat({ key: 'M part', label: t`Imports ${m.partial}, ${months(m)}`, value: growth(d.imports_yoy_pct), ctx: t`${d.comparable_importers} countries, same months of ${m.partial - 1}` }),
          stat({ key: 'X part', label: t`Exports ${m.partial}, ${months(m)}`, value: growth(d.exports_yoy_pct), ctx: t`${d.comparable_exporters} countries, same months of ${m.partial - 1}` })),
        board('two', trend(m, unit, 470), yearly(m, 470)),
      ],
    };
  },

  countries(m, { y, f, c }, act) {
    const all = y === ALL, list = rankingOf(m, y, f), lead = list[0], id = c || lead.id, pick = v => act.set({ c: v }), when = period(m, y);
    const first10 = list.slice(0, 10), share10 = first10.reduce((s, r) => s + r.share, 0);
    // Top ten of the latest year, plus the former leaders that can no longer be ranked.
    const ranks = m.years.map(v => new Map(m.ranking(v, f).map(r => [r.id, r]))), ids = new Set([...ranks.at(-1).values()].filter(r => r.rank <= 10).map(r => r.id));
    for (const g of m.absent(m.full)) if (ranks.some(r => r.get(g.id)?.rank <= 3)) ids.add(g.id);
    if (c && ranks.some(r => r.get(c)?.rank <= 10)) ids.add(c);
    const bump = [...ids].map(v => ({ id: v, name: place(m.places.get(v)), ranks: ranks.map(r => r.get(v)?.rank ?? null), values: ranks.map(r => r.get(v)?.value ?? null), end: usd(ranks.at(-1).get(v)?.value) }));
    const table = { cols: [{ key: 'label', label: t('Country') }, { key: 'rank', label: t('Position'), num: 1 }, { key: 'value', label: t('Value (USD)'), num: 1, fmt: usdFull }, { key: 'share', label: t('Share of ranked countries (%)'), num: 1, fmt: v => share(v) }], rows: list.map(r => ({ ...r, label: place(r.name) })) };
    return {
      title: all ? (f === 'M' ? t`${cap(say(lead.name))} leads imports for ${when} with ${usd(lead.value)}` : t`${cap(say(lead.name))} leads exports for ${when} with ${usd(lead.value)}`)
        : f === 'M' ? t`${cap(say(lead.name))} leads imports with ${usd(lead.value)}` : t`${cap(say(lead.name))} leads exports with ${usd(lead.value)}`,
      sub: all ? t`Sum of ${when}. The ten largest of ${list.length} countries with complete data in every year hold ${share(share10, 0)}` : t`The ten largest of ${list.length} ranked countries hold ${share(share10, 0)} of the value in ${when}`,
      body: [
        board('map-side night', h('section', { class: 'figure' }, h('header', {}, h('div', { class: 'fig-title' }, h('h2', {}, all ? t`${FLOW(f)} by country, sum of ${when}` : t`${FLOW(f)} by country, ${when}`)), valueScale(f, y, y === m.partial && lacking(m, y))),
          canvas(valueMap(m, { y, f }, { go: (tab, p) => pick(p.c) }, { zoomKey: 'countries', ratio: .47, maxHeight: 600, selected: id }), 'mapbox'), missing(m, y, f)), profile(m, id, y, act)),
        board('two', figure({
          name: f === 'M' ? t('Importer ranking by year') : t('Exporter ranking by year'), title: f === 'M' ? t('Importer ranking by year') : t('Exporter ranking by year'), sub: t`Ten largest. Value in ${m.full}`,
          draw: bumpChart({ rows: bump, years: m.years, flow: f, selected: id, active: y, onSelect: pick, label: t('Ranking by year'), noData: t('no data'), tip: (r, i) => tipRows(`${r.name}, ${m.years[i]}`, [[t('Position'), String(r.ranks[i])], [FLOW(f), usd(r.values[i], 2), f]]) }),
          table: { cols: [{ key: 'name', label: t('Country') }, ...m.years.map((v, i) => ({ key: i, label: String(v), num: 1 }))], rows: bump.map(r => ({ name: r.name, ...r.ranks })) },
          note: t('Only countries with twelve months of data are ranked. When a large country has no data, the ones below move up without having changed their trade.'),
        }), figure({
          name: t('Share by country'), title: t`Share of ${f === 'M' ? t('imports') : t('exports')}, ${when}`, sub: all ? t`Each area is a share of the ${list.length} countries with complete data in every year` : t`Each area is a share of the ${list.length} ranked countries`,
          draw: treemap({ height: 520, max: 26, selected: id, onSelect: pick, label: t('Share by country'), tip: r => r.id ? tipRows(r.name, [[FLOW(f), usd(r.value, 2), f], [t('Share'), share(r.share)]]) : tipRows(r.name, [[FLOW(f), usd(r.value, 2), f], [t('Share'), share(r.share)]]),
            rows: [...list.slice(0, 24).map(r => ({ id: r.id, name: place(r.name), value: r.value, share: r.share, cls: valueCls(f, r.value, y), lines: [share(r.share), usd(r.value)] })), rest(list.slice(24))] }),
          table, note: all ? [sumNote(m, list.length), ' ', t('Values are the trade declared by each country. They are not retail sales.')] : t('Values are the trade declared by each country. They are not retail sales.'),
        })),
      ],
    };
  },

  growth(m, { y, f, basis }, act) {
    const start = basis === 'start' && y !== m.partial, from = start ? m.first.year : y - 1, list = m.movers(y, f, start ? 'start' : 'prev').map(r => ({ ...r, label: place(r.name) })), lead = list[0];
    const shown = list.filter(r => r.now >= MINIMUM && r.pct != null).map(r => ({ ...r, name: r.label })), ref = !start && m.annual.find(r => r.year === y)?.[f === 'M' ? 'imports_yoy_pct' : 'exports_yoy_pct'];
    const more = r => [[t('Months compared'), String(r.months)]], open = id => act.go('countries', { c: id, y: y === m.partial ? m.full : y }), grew = list.filter(r => r.gain > 0).length;
    const span = v => y === m.partial ? `${v}, ${months(m)}` : String(v);
    const table = {
      cols: [{ key: 'label', label: t('Country') }, { key: 'gain', label: t('Change (USD)'), num: 1, fmt: usdFull }, { key: 'pct', label: t('Change (%)'), num: 1, fmt: v => growth(v) }, { key: 'before', label: span(from), num: 1, fmt: usdFull }, { key: 'now', label: span(y), num: 1, fmt: usdFull }, { key: 'months', label: t('Months compared'), num: 1 }],
      rows: list,
    };
    return {
      title: f === 'M' ? t`${cap(say(lead.name))} adds the most imports: ${gain(lead.gain)}` : t`${cap(say(lead.name))} adds the most exports: ${gain(lead.gain)}`,
      sub: y === m.partial ? t`${grew} of ${list.length} countries grow, ${months(m)} ${y} against the same months of ${from}` : t`${grew} of ${list.length} countries grow, ${y} against ${from}`,
      body: board('wide-side', figure({
        name: t('Market size and growth'), title: t('Market size and growth'), sub: t('The larger the bubble, the larger the change in dollars'),
        controls: h('div', { class: 'legend' }, h('span', {}, h('i', { class: `dotkey ${f}` }), t('Increase')), h('span', {}, h('i', { class: 'dotkey down' }), t('Decrease'))),
        draw: bubbleChart({
          rows: shown, flow: f, height: 640, onSelect: open, fmtX: v => usd(v, 0), fmtY: v => growth(v, 0), label: t('Market size and growth'), xLabel: f === 'M' ? t`Imports ${span(y)} (USD, log scale) →` : t`Exports ${span(y)} (USD, log scale) →`, yLabel: t`↑ Change against ${span(from)}`,
          reference: ref ? { value: ref, label: t`All compared countries: ${growth(ref)}` } : null, tip: r => changeTip(r, more(r), t('Select to see its profile')),
        }),
        table, note: [t`The chart shows markets above ${usd(MINIMUM, 0)}; the table lists them all.`, ' ', t('Growth beyond the axis is drawn at its edge; the exact value is in the tooltip and in the table.'), ' ',
          y === m.partial ? t('Countries have reported a different number of months, so their dollar amounts are not strictly comparable with each other.') : t('Only countries with twelve months of data in both years are compared. Values are in current dollars.')],
      }), figure({
        name: t('Largest increases in dollars'), title: t('Largest increases in dollars'), controls: h('div', { class: 'legend' }, h('span', {}, h('i', { class: `dotkey ${f} old` }), span(from)), h('span', {}, h('i', { class: `dotkey ${f}` }), span(y))),
        draw: dumbbell({ rows: list.filter(r => r.gain > 0).slice(0, 10).map(r => ({ ...r, name: r.label })), flow: f, rowHeight: 62, onSelect: open, label: t('Largest increases in dollars'), fmt: v => usd(v, 0), text: r => `${gain(r.gain)} (${growth(r.pct)})`, tip: r => changeTip(r, more(r)) }),
        table, note: list.at(-1).gain < 0 && t`Largest decrease: ${place(list.at(-1).name)}, ${usd(list.at(-1).gain)} (${growth(list.at(-1).pct)}).`,
      })),
    };
  },

  flows(m, { y, n, c }, act) {
    const sum = y === ALL, when = period(m, y), all = (sum ? m.pairsAll() : m.pairs(y)).map(r => ({ ...r, a: place(r.fromName), b: place(r.toName) })), name = c && m.places.get(c), hub0 = m.hub(all.slice(0, 10));
    const buys = c ? all.filter(r => r.to === c).slice(0, n / 2) : [], sells = c ? all.filter(r => r.from === c).slice(0, n / 2) : [], rows = c ? [...buys, ...sells].sort((a, b) => b.value - a.value) : all.slice(0, n);
    const cls = r => c ? (r.to === c ? 'M' : 'X') : PALETTE[r.from] || 'other', total = c && rankingOf(m, y, 'M').find(r => r.id === c)?.value, pick = v => act.set({ c: v === c ? 0 : v });
    const node = new Map(), add = (key, o) => { if (!node.has(key)) node.set(key, { key, ...o }); return key; };
    const links = rows.map(r => c
      ? r.to === c ? { r, s: add(`0:${r.from}`, { col: 0, id: r.from, name: r.a, cls: 'M' }), t: add('c', { col: 1, middle: true, id: c, name: place(name) }) } : { r, s: add('c', { col: 1, middle: true, id: c, name: place(name) }), t: add(`2:${r.to}`, { col: 2, id: r.to, name: r.b, cls: 'X' }) }
      : { r, s: add(`0:${r.from}`, { col: 0, id: r.from, name: r.a, cls: cls(r) }), t: add(`1:${r.to}`, { col: 1, id: r.to, name: r.b }) }).map(l => ({ ...l, value: l.r.value, cls: cls(l.r) }));
    const tip = r => tipRows(`${r.a} → ${r.b}`, sum ? [[t`Value, ${when}`, usd(r.value, 2)], [t('Years with twelve months'), `${r.years} / ${m.years.length}`]] : [[t('Value'), usd(r.value, 2)], ...(y === m.partial ? [] : [[t('Change on a year earlier'), growth(r.pct)]])]);
    const table = { cols: [{ key: 'a', label: t('Supplier') }, { key: 'b', label: t('Importer') }, { key: 'value', label: t('Value (USD)'), num: 1, fmt: usdFull }, sum ? { key: 'years', label: t('Years with twelve months'), num: 1 } : y !== m.partial && { key: 'pct', label: t('Change on a year earlier (%)'), num: 1, fmt: v => growth(v) }].filter(Boolean), rows: c ? all.filter(r => r.to === c || r.from === c) : all.slice(0, 100) };
    const size = c ? Math.max(600, Math.max(buys.length, sells.length) * 46) : { 10: 520, 20: 700, 40: 940 }[n];
    const title = !c ? t`${cap(say(hub0.name))} is the supplier in ${hub0.count} of the ${10} largest trade routes`
      : buys.length && total ? t`${cap(say(buys[0].fromName))} provides ${share(buys[0].value / total * 100, 0)} of the imports of ${say(name)}` : sells.length ? t`${cap(say(sells[0].toName))} is the largest buyer from ${say(name)}: ${usd(sells[0].value)}` : place(name);
    const noImports = !c ? null : sum ? t`${place(name)} does not have twelve months of imports in every year, ${when}, so it is not in this total.` : t`${place(name)} has no complete import data in ${when}.`;
    const gap = c && (!buys.length || !sells.length) && h('p', { class: 'flag' }, !buys.length ? noImports : t`No country with complete data reports imports from ${place(name)} in every month of ${when}.`);
    return {
      title, sub: sum ? (c ? t`Main suppliers and buyers of ${say(name)}, sum of ${when}` : t`The ${n} largest bilateral routes, sum of ${when}`) : c ? t`Main suppliers and buyers of ${say(name)} in ${when}` : t`The ${n} largest bilateral routes in ${when}`,
      body: [rows.length ? [gap, board('wide-side', figure({
        name: t('Trade flows'), title: c ? t('Suppliers → country → buyers') : t('Suppliers → buyers'), sub: t('Hover over a country to isolate its routes; select it to explore it'), table,
        controls: h('div', { class: 'legend' }, (c ? [['M', t('What it imports')], ['X', t('What its buyers import from it')]] : [...new Set(rows.filter(r => PALETTE[r.from]).map(r => r.from))].map(id => [PALETTE[id], place(m.places.get(id))]).concat([['other', t('Other suppliers')]])).map(([k, l]) => h('span', {}, h('i', { class: `dotkey ${k}` }), l))),
        draw: sankey({ nodes: [...node.values()], links, height: size, label: t('Trade flows'), fmt: v => usd(v), onSelect: pick, tip: l => tip(l.r) }),
        note: [y === m.partial ? t`Values are the imports declared by the buying country in ${when}, from partners with trade in each of those ${m.span} months. It is a partial period and is not compared with full years.`
          : t('Values are the imports declared by the buying country, from partners with trade in all twelve months. Countries without complete data do not appear as buyers, but they can appear as suppliers.'),
          sum && ' ', sum && t`The sum covers the ${m.complete('M').size} importers with twelve months of data in every year from ${m.first.year} to ${m.full}, in current dollars. A year in which a route was not reported for twelve months is not added, so some routes are summed over fewer years.`],
      }), h('div', { class: 'side' }, h('section', { class: 'figure night' }, h('header', {}, h('h2', {}, t('Routes on the map'))),
        canvas(worldMap({ topo: m.topo, zoomKey: 'flows', ratio: .5, label: t('Routes on the map'), arcs: rows.map(r => ({ ...r, cls: cls(r) })), arcTip: tip, onSelect: pick, values: new Map([...m.places].map(([id, nm]) => [id, { name: nm, cls: rows.some(r => r.from === id || r.to === id) ? 'part' : 'none' }])), tip: (v, nm) => tipRows(place(v?.name || nm), [], v && t('Select to see its trade partners')) }), 'mapbox')),
      h('section', { class: 'figure' }, h('header', {}, h('h2', {}, t('Largest routes'))), h('ol', { class: 'routes' }, rows.slice(0, 10).map(r => h('li', {}, h('i', { class: `dotkey ${cls(r)}` }), h('span', {}, `${r.a} → ${r.b}`), h('b', {}, usd(r.value)), h('em', { class: r.pct < 0 ? 'neg' : '' }, r.pct == null ? '' : growth(r.pct)))))))) ]
        : emptyState(noImports, h('button', { type: 'button', class: 'btn', onclick: () => act.set({ c: 0 }) }, t('Back to all countries'))),
      board('', composition(m, { y, c }, all))],
    };
  },

  categories(m, { y, f }) {
    const fast = m.fastest(y, f), run = m.streak(y, f), list = m.cats(y, f).sort((a, b) => b.now - a.now), big = list[0], years = yearsOf(m, 'categories'), sum = list.reduce((s, r) => s + r.now, 0);
    const series = list.map(r => ({ ...r, label: t(r.name), rows: years.map(v => ({ year: v, partial: v === m.partial, v: m.cats(v, f).find(k => k.code === r.code).pct })) })), all = series.flatMap(s => s.rows.map(r => r.v));
    const when = y === m.partial ? t`${months(m)} ${y} against the same months of ${y - 1}` : t`${y} against ${y - 1}`;
    return {
      title: run > 1 ? t`${t(fast.name)}: the fastest growth for ${run} years in a row` : t`${t(fast.name)} grows the fastest: ${growth(fast.pct)}`,
      sub: t`${t(big.name)} is the largest category, with ${share(big.now / sum * 100, 0)} of the value`,
      body: board('two', categoryMap(m, { y, f }, 620, null, when), figure({
        name: t('Growth by category and year'), title: t('Growth by category and year'), sub: f === 'M' ? t('Change in imports, in %. All panels share the same scale') : t('Change in exports, in %. All panels share the same scale'),
        chart: h('div', { class: 'minis' }, series.map(s => {
          const host = h('div', { class: 'chart' });
          host.draw = miniColumns({ rows: s.rows, flow: f, domain: [Math.min(0, ...all), Math.max(...all)], active: y, height: 178, label: s.label, fmt: v => growth(v).replace(/[+%]/g, ''), tip: d => tipRows(s.label, [[d.partial ? `${d.year} (${months(m)})` : String(d.year), growth(d.v), f]]) });
          return h('div', { class: s.code === fast.code ? 'lead' : '' }, h('h3', {}, s.label), host);
        })),
        table: { cols: [{ key: 'label', label: t('Category') }, ...years.map(v => ({ key: v, label: v === m.partial ? `${v} (${months(m)})` : String(v), num: 1, fmt: n => growth(n) }))], rows: series.map(s => ({ label: s.label, ...Object.fromEntries(s.rows.map(r => [r.year, r.v])) })) },
        note: t('Each year compares the countries and months available in both years, so the group of countries changes. The equivalence between versions of the product classification (HS) is still being verified.'),
      })),
    };
  },

  data(m, { y }) {
    const meta = m.meta, rows = m.coverage, now = rows.find(r => r.year === m.partial), full = rows.find(r => r.year === m.full), sum = y === ALL, here = sum ? null : rows.find(r => r.year === y);
    const reported = sum ? m.presenceAll() : m.presence(y), top = sum ? m.years.length : here.available_months, span = `${m.first.year}–${m.partial}`, n = m.years.length;
    // All years: the colour counts the complete years (twelve months of imports) between the first and the last complete year.
    const band = sum ? v => v.full >= n ? 3 : v.full >= n / 2 ? 2 : 1 : v => v.months >= top ? 3 : v.months >= top / 2 ? 2 : 1;
    const label = sum ? { 3: t`All ${n} years complete`, 2: t`${n / 2}–${n - 1} complete years`, 1: t`0–${n / 2 - 1} complete years` } : { 3: t`${top} months`, 2: t`${Math.ceil(top / 2)}–${top - 1} months`, 1: t`1–${Math.ceil(top / 2) - 1} months` };
    const mapTip = sum
      ? (v, nm) => v ? tipRows(place(v.name), [[t('Years with data'), `${v.years} / ${rows.length}`], [t('Complete years of imports'), `${v.full} / ${n}`]], t`Complete: twelve months of imports, ${m.first.year}–${m.full}`) : tipRows(place(nm), [], t`No data, ${span}`)
      : (v, nm) => v ? tipRows(place(v.name), [[t('Months of imports'), `${v.months} / ${top}`], [t('Months of exports'), `${v.exports ?? 0} / ${top}`]]) : tipRows(place(nm), [], t`No data for ${y}`);
    const defs = [
      [t('What is measured'), t('International trade in six product groups (HS 3303, 3304, 3305, 3306, 3307 and 3401), in current US dollars, as declared by each country to UN Comtrade. It is not retail sales, and imports and exports should not be added together as a market size.')],
      [t('Who is included'), t`${meta.countries_and_territories} countries and territories. The European Union and ASEAN are excluded from totals to avoid counting the same trade twice.`],
      [t('How periods are compared'), t`The ${m.first.year}–${m.full} trend uses a fixed group of ${meta.historical_comparable_countries} countries. Other growth rates compare only equivalent countries and months, so they can differ slightly from the trend. Rankings need twelve months of data.`],
      [t('Missing data'), t('Missing data is never replaced with zero. A country without complete data is left out of the rankings.')],
      [t('Data quality'), t`${int(meta.total_records)} records and ${meta.duplicate_records} duplicates. ${int(meta.available_datasets)} of ${int(meta.expected_datasets)} expected datasets are available, and ${share(meta.reconciliation_pct, 2)} of totals match the sum of their parts.`],
      [t('Known limits'), t('There are 14 reconciliation differences, all in Paraguay. Grenada has no records for these categories in January 2023. The equivalence between versions of the product classification (HS) is still being verified.')],
    ];
    return {
      title: sum ? t`${meta.countries_and_territories} countries and territories have reported data at least once, ${span}` : y === m.partial ? t`${now.reporters} countries have reported data for ${m.partial} so far` : t`${here.reporters} countries have data for ${y}; ${now.reporters} for ${m.partial} so far`, sub: t('Fewer countries means less information available, not less trade'),
      body: [
        h('dl', { class: 'strip' },
          stat({ label: t('Trade records'), value: int(meta.total_records), ctx: t`${meta.historical_months} months, ${m.first.year}–${m.partial}` }), stat({ label: t('Countries and territories'), value: String(meta.countries_and_territories), ctx: t('with data in at least one month') }),
          stat({ label: t`Countries with data, ${m.full}`, value: String(full.reporters), ctx: t('with data available') }), stat({ key: 'part', label: t`Countries with data, ${m.partial}`, value: String(now.reporters), ctx: t`${cap(months(m))}, still open` })),
        board('wide-side', h('section', { class: 'figure night' }, h('header', {}, h('div', { class: 'fig-title' }, h('h2', {}, sum ? t`Who has reported, ${span}` : t`Who has reported in ${y}`), h('p', {}, sum ? t`Complete years of imports, ${m.first.year}–${m.full}` : t`${here.reporters} countries with imports data`)), scale([3, 2, 1].map(k => [`cov-${k}`, label[k]]), t('No data'))),
          canvas(worldMap({ topo: m.topo, zoomKey: 'data', label: sum ? t`Who has reported, ${span}` : t`Who has reported in ${y}`, values: new Map([...reported].map(([id, r]) => [id, { ...r, cls: `cov-${band(r)}` }])), tip: mapTip }), 'mapbox')),
        figure({
          name: t('Countries with data by year'), title: t('Countries with data by year'), sub: t`${m.partial} is still receiving data`,
          draw: countColumns({ height: 400, label: t('Countries with data by year'), rows: rows.map(r => ({ ...r, value: r.reporters, partial: r.partial_year })), tip: r => tipRows(r.partial ? `${r.year} (${months(m)})` : String(r.year), [[t('Countries with data'), String(r.reporters)], [t('With imports'), String(r.importers)], [t('With exports'), String(r.exporters)]]) }),
          table: { cols: [{ key: 'year', label: t('Year') }, { key: 'reporters', label: t('Countries with data'), num: 1 }, { key: 'importers', label: t('With imports'), num: 1 }, { key: 'exporters', label: t('With exports'), num: 1 }, { key: 'available_months', label: t('Months available'), num: 1 }], rows },
        })),
        h('div', { class: 'method' }, defs.map(([k, v], i) => about(`method${i}`, h('p', {}, v), k))),
      ],
    };
  },
};

/* Pieces used by more than one view ------------------------------------------------------------------ */
// A fixed colour for four large suppliers, whatever their position; the others share a neutral one.
const PALETTE = { 251: 's1', 842: 's2', 410: 's3', 380: 's4' };
const rest = list => { const value = list.reduce((s, r) => s + r.value, 0), part = list.reduce((s, r) => s + r.share, 0); return { id: null, name: t`Other ${list.length} countries`, value, share: part, cls: 'rest', lines: [share(part), usd(value)] }; };
const CATEGORY_BREAKS = [4, 7, 10, 15];
function categoryMap(m, { y, f }, height, onSelect, when) {
  const list = m.cats(y, f).map(r => ({ ...r, label: t(r.name) })).sort((a, b) => b.now - a.now), sum = list.reduce((s, r) => s + r.now, 0);
  return figure({
    name: t('Size and growth by category'), title: t('Size and growth by category'), sub: when ? (f === 'M' ? t`Area: imports. Colour: ${when}` : t`Area: exports. Colour: ${when}`) : t`Area: imports in ${y}. Colour: growth on ${y - 1}`, controls: rateScale(f, CATEGORY_BREAKS),
    draw: treemap({ height, max: height > 500 ? 30 : 22, onSelect, label: t('Size and growth by category'), rows: list.map(r => ({ id: r.code, name: r.label, value: r.now, cls: rateCls(f, r.pct, CATEGORY_BREAKS), lines: [growth(r.pct), usd(r.now)], r })), tip: d => changeTip(d.r, [[t('Share'), share(d.value / sum * 100)], [t('HS heading'), d.r.code]]) }),
    table: { cols: [{ key: 'label', label: t('Category') }, { key: 'code', label: t('HS heading') }, { key: 'now', label: String(y), num: 1, fmt: usdFull }, { key: 'before', label: String(y - 1), num: 1, fmt: usdFull }, { key: 'gain', label: t('Change (USD)'), num: 1, fmt: usdFull }, { key: 'pct', label: t('Change (%)'), num: 1, fmt: v => growth(v) }], rows: list },
    note: t('A large category adds many dollars even with moderate growth. Growth shows commercial movement between countries. It does not measure profit, consumer demand or future results.'),
  });
}
/** Bilateral trade composition: the six categories of one relationship, declared by one country only.
    The pair starts at the largest route of the year (or of the selected country) and keeps the reader's choice while the
    tab is redrawn; choosing another country in the tab filter starts again from its largest route. */
const chosen = { from: null, to: null, f: 'M', c: 0 };
function composition(m, { y, c }, routes) {
  if (chosen.c !== c) Object.assign(chosen, { from: null, to: null, c });
  const start = c ? routes.find(r => r.from === c || r.to === c) : routes[0];
  const current = () => ({ from: chosen.from ?? start?.from ?? (c || null), to: chosen.to ?? start?.to ?? null, f: chosen.f });
  const choose = patch => { Object.assign(chosen, current(), patch); fill(); };
  const name = t('Bilateral trade composition'), when = period(m, y), sub = h('p'), result = h('div', { class: 'fig-view' }), cur = current();
  const options = [...m.places].map(([value, nm]) => ({ value, label: place(nm), keywords: nm })).sort((a, b) => a.label.localeCompare(b.label, lang));
  const pickers = h('div', { class: 'pick' },
    combobox({ label: t('Origin'), options, value: cur.from, onChange: from => choose({ from }) }),
    combobox({ label: t('Destination'), options, value: cur.to, onChange: to => choose({ to }) }),
    segmented({ label: t('Flow'), value: cur.f, onChange: f => choose({ f }), options: FLOWS().map(([value, label]) => ({ value, label, cls: `is-${value}` })) }));
  let token = 0;
  async function fill() {
    const { from, to, f } = current(), mine = ++token, stop = text => { result.replaceChildren(emptyState(text)); };
    hideTip();
    if (!from || !to) { sub.textContent = ''; return stop(t('Select a country of origin and a country of destination.')); }
    if (from === to) { sub.textContent = ''; return stop(t('Select two different countries.')); }
    const a = say(m.places.get(from)), b = say(m.places.get(to)), d = m.declarer(from, to, f, y), who = cap(f === 'M' ? b : a);
    sub.textContent = `${f === 'M' ? t`Imports of ${b} from ${a}, as declared by ${b}` : t`Exports of ${a} to ${b}, as declared by ${a}`}, ${when}`;
    if (!d.reports) return stop(f === 'M' ? t`${cap(b)} does not declare its imports in this dataset. Select Exports to see the trade declared by ${a}.` : t`${cap(a)} does not declare its exports in this dataset. Select Imports to see the trade declared by ${b}.`);
    if (!d.complete) return stop(t`${who} does not have twelve months of data in every year, ${when}, so it is not in this total.`);
    result.replaceChildren(loading(t('Loading trade records…')));
    let file;
    try { file = await partnerFile(d.id, m.meta.generated_at); } catch (e) { if (mine === token) result.replaceChildren(errorState(e.message, fill)); return; }
    if (mine !== token) return; // a newer selection is already being drawn
    const r = m.mix(file, from, to, f, y);
    if (!r.years.length) return stop(y === ALL ? t`${who} did not declare this trade in all twelve months of any year, ${when}. Missing months are not counted as zero.` : y === m.partial ? t`${who} did not declare this trade in every month of ${when}. Missing months are not counted as zero.` : t`${who} did not declare this trade in all twelve months of ${y}. Missing months are not counted as zero.`);
    if (y === ALL) sub.textContent += `. ${t`Sum of the ${r.years.length} of ${m.years.length} years declared in all twelve months`}`;
    const rows = r.rows.map((k, i) => ({ ...k, label: t(k.name), lead: i === 0 && k.value != null }));
    const gaps = rows.some(k => k.value == null || k.months < r.possible), lead = rows[0];
    const tag = k => [k.lead && t('Predominant'), k.value != null && k.months < r.possible && t`${k.months}/${r.possible} months`].filter(Boolean).join(' · ');
    result.replaceChildren(
      h('p', { class: 'flag' }, h('b', {}, t`${lead.label} predominates: ${share(lead.share)} of ${usd(r.total)}.`), gaps && ' ', gaps && t('Some categories were not declared in every month. Percentages refer only to the declared value available; missing months are not counted as zero.')),
      canvas(shareBars({
        rows: rows.map(k => ({ ...k, name: k.label })), flow: f, label: `${name}: ${sub.textContent}`, none: t('No records declared'), tag, text: k => `${usd(k.value)} · ${share(k.share)}`,
        tip: k => k.value == null ? tipRows(k.label, [[t('HS heading'), k.code]], t('No records declared. Not counted as zero.'))
          : tipRows(k.label, [[FLOW(f), usd(k.value, 2), f], [t('Share'), share(k.share)], [t('Months with records'), `${k.months} / ${r.possible}`], [t('HS heading'), k.code]]),
      })));
  }
  const note = [t('Each value is declared by one country only: imports by the destination, exports by the origin. The two are never added, because they describe the same trade and usually differ.'), ' ',
    t('A year is included only when the relationship was declared in all twelve months, as in the routes above. Missing data is never counted as zero, and percentages are shares of the value declared in the six categories. The European Union and ASEAN are not included.'),
    y === m.partial && ' ', y === m.partial && t`For ${when}, the relationship must be declared in each of those ${m.span} months; it is a partial period and is not compared with full years.`,
    y === ALL && ' ', y === ALL && t`The sum adds current dollars of ${m.first.year}–${m.full} only when the declaring country has twelve months of data in every one of those years; ${m.partial} is not included.`];
  const el = h('section', { class: 'figure composition' }, h('header', {}, h('div', { class: 'fig-title' }, h('h3', {}, name), sub)), pickers, result, about(name, h('p', {}, note)));
  fill();
  return el;
}
/** Profile of one country, next to the map. */
function profile(m, id, y, act) {
  const all = m.history(id), name = m.places.get(id), pairs = y === ALL ? m.pairsAll() : m.pairs(y), last = all.filter(r => r.M != null).at(-1), when = period(m, y);
  const now = y === ALL || y === m.partial ? Object.fromEntries(['M', 'X'].flatMap(f => { const r = rankingOf(m, y, f).find(q => q.id === id); return [[f, r?.value ?? null], [`rank${f}`, r?.rank ?? null]]; })) : all.find(r => r.year === y);
  const side = (f, label) => h('div', { class: `stat ${f}` }, h('dt', {}, label), h('dd', { class: 'big' }, usd(now[f])), h('dd', { class: 'ctx' }, now[`rank${f}`] ? t`Position ${now[`rank${f}`]} of ${rankingOf(m, y, f).length}` : lacking(m, y)));
  const partners = (label, list, key, f) => h('div', { class: `partners ${f}` }, h('h3', {}, label), list.length ? h('ul', {}, list.slice(0, 4).map(r => h('li', {}, h('button', { type: 'button', onclick: () => act.set({ c: r[key] }) }, place(r[`${key}Name`])), h('b', {}, usd(r.value))))) : h('p', { class: 'ctx' }, t('No data')));
  return h('section', { class: 'figure profile', 'aria-live': 'polite' }, h('header', {}, h('h2', {}, place(name))),
    h('dl', {}, side('M', t`Imports ${when}`), side('X', t`Exports ${when}`)),
    h('div', {}, canvas(spark({ height: 96, label: t`Trade of ${place(name)} by year`, series: [{ key: 'M', values: all.map(r => r.M) }, { key: 'X', values: all.map(r => r.X) }] })), h('p', { class: 'span' }, h('span', {}, String(m.first.year)), last && last.year !== m.full && h('span', {}, t`Last full year: ${last.year}`), h('span', {}, String(m.full)))),
    h('div', { class: 'pair' }, partners(t('Buys from'), pairs.filter(r => r.to === id), 'from', 'M'), partners(t('Sells to'), pairs.filter(r => r.from === id), 'to', 'X')),
    h('button', { type: 'button', class: 'btn', onclick: () => act.go('flows', { c: id }) }, t('See its trade flows')));
}

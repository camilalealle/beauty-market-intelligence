// Dashboard charts (D3). Colour comes from CSS classes: M = imports (blue), X = exports (turquoise).
import { t } from './i18n.js';
import { h, showTip, hideTip } from './ui.js';
const d3 = window.d3;
let uid = 0;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const base = (host, w, height, label) => d3.select(host).append('svg')
  .attr('width', w).attr('height', height).attr('viewBox', `0 0 ${w} ${height}`).attr('role', 'img').attr('aria-label', label);
/** Diagonal texture for the partial year, so it is never read as a complete one. */
const hatch = (svg, f) => {
  const id = `hatch${++uid}`, p = svg.append('defs').append('pattern').attr('id', id).attr('width', 7).attr('height', 7).attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(45)');
  p.append('rect').attr('width', 7).attr('height', 7).attr('class', `hatch-bg ${f}`);
  p.append('line').attr('y2', 7).attr('class', `hatch-line ${f}`);
  return `url(#${id})`;
};
const grid = (svg, y, ticks, x0, x1, fmt) => svg.append('g').selectAll('g').data(ticks).join('g').attr('transform', d => `translate(0,${y(d)})`).call(g => {
  g.append('line').attr('class', d => d === 0 ? 'axis' : 'grid').attr('x1', x0).attr('x2', x1);
  g.append('text').attr('class', 'tick').attr('x', x0 - 10).attr('dy', '.32em').attr('text-anchor', 'end').text(d => fmt(d));
});
const tipOn = (sel, html) => sel.on('pointermove', (e, d) => showTip(html(d), e.clientX, e.clientY)).on('pointerleave', hideTip);
/** Shortens a name to its room: first without its bracket, then with an ellipsis. */
const cut = (s, room, ch) => {
  if (s.length * ch <= room) return s;
  const plain = s.replace(/ \(.*\)/, '');
  return plain.length * ch <= room ? plain : `${plain.slice(0, Math.max(1, Math.floor(room / ch) - 1))}…`;
};
/** Words arranged in lines of at most `room` characters. */
const wrap = (s, room) => s.split(' ').reduce((lines, word) => {
  const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
  if (lines.length && joined.length <= room) lines[lines.length - 1] = joined; else lines.push(word);
  return lines;
}, []);

/** Annual lines with soft areas. `zero: false` is for indexed series. */
export function trendChart({ series, years, fmt, axisFmt, tip, label, height = 420, zero = true }) {
  return (host, w) => {
    const n = years.length, svg = base(host, w, height, label).attr('tabindex', 0), all = series.flatMap(s => s.values);
    const y = d3.scaleLinear([zero ? 0 : d3.min(all) * .96, d3.max(all) * 1.06], [height - 34, 28]).nice(4), ticks = y.ticks(4);
    const small = w < 480, left = small ? 10 : Math.max(...ticks.map(v => axisFmt(v).length)) * 7.6 + 14, x = d3.scaleLinear([0, n - 1], [left + (small ? 34 : 26), w - 44]);
    grid(svg, y, ticks, left, w - 4, small ? () => '' : axisFmt); // narrow charts keep the first and last values, the tooltip and the table
    years.forEach((v, i) => svg.append('text').attr('class', 'tick').attr('x', x(i)).attr('y', height - 8).attr('text-anchor', 'middle').text(v));
    const cross = svg.append('line').attr('class', 'cross').attr('y1', 20).attr('y2', height - 34).style('display', 'none');
    if (zero) for (const s of series) { // an area needs a zero baseline
      const id = `fade${++uid}`, g = svg.append('defs').append('linearGradient').attr('id', id).attr('x2', 0).attr('y2', 1);
      g.append('stop').attr('class', `fade ${s.key}`).attr('stop-opacity', .24);
      g.append('stop').attr('offset', 1).attr('class', `fade ${s.key}`).attr('stop-opacity', 0);
      svg.append('path').datum(s.values).attr('fill', `url(#${id})`).attr('d', d3.area().x((d, i) => x(i)).y0(height - 34).y1(d => y(d)));
    }
    const shared = series.every(s => s.values[0] === series[0].values[0]); // indexed series start at the same point
    series.forEach((s, k) => {
      svg.append('path').datum(s.values).attr('class', `line ${s.key}`).attr('d', d3.line().x((d, i) => x(i)).y(d => y(d)));
      svg.append('g').selectAll('circle').data(s.values).join('circle').attr('class', `dot ${s.key}`).attr('r', 5.5).attr('cx', (d, i) => x(i)).attr('cy', d => y(d));
      const below = s.values[n - 1] === d3.min(series, q => q.values[n - 1]);
      for (const i of shared && k ? [n - 1] : [0, n - 1])
        svg.append('text').attr('class', 'value').attr('x', i ? w - 4 : x(0)).attr('y', y(s.values[i]) + (below && !(shared && !i) ? (i ? 36 : 28) : -15)).attr('text-anchor', i ? 'end' : 'middle').text(fmt(s.values[i]));
    });
    let at = n - 1;
    const focus = (i, cx, cy) => {
      at = Math.max(0, Math.min(n - 1, i));
      cross.style('display', null).attr('x1', x(at)).attr('x2', x(at));
      const r = svg.node().getBoundingClientRect();
      showTip(tip(at), cx ?? r.left + x(at), cy ?? r.top + 30);
    };
    const out = () => { cross.style('display', 'none'); hideTip(); };
    svg.on('pointermove', e => focus(Math.round(x.invert(d3.pointer(e)[0])), e.clientX, e.clientY)).on('pointerleave', out).on('blur', out)
      .on('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); focus(at + d); } });
  };
}

/** Year-on-year columns. The partial year sits in its own textured zone. rows: [{ year, M, X, partial }] */
export function growthColumns({ rows, flows = ['M', 'X'], fmt, axisFmt, tip, label, partialLabel = [], height = 420 }) {
  return (host, w) => {
    const svg = base(host, w, height, label), top = 48, foot = 34, left = 46, gap = w < 520 ? 10 : 26, n = rows.length, step = (w - left - 8 - gap) / n;
    const vals = rows.flatMap(r => flows.map(f => r[f])), y = d3.scaleLinear([Math.min(0, d3.min(vals)), d3.max(vals)], [height - foot, top]).nice(4);
    const bar = Math.min(44, step * .42), x = i => left + step * (i + .5) + (rows[i].partial ? gap : 0), p = rows.findIndex(r => r.partial);
    if (p >= 0) {
      svg.append('rect').attr('class', 'zone').attr('x', x(p) - step / 2 - 2).attr('width', step + 4).attr('height', height).attr('rx', 6);
      partialLabel.forEach((s, i) => svg.append('text').attr('class', 'zone-label').attr('x', x(p)).attr('y', 17 + i * 15).attr('text-anchor', 'middle').text(s));
    }
    grid(svg, y, y.ticks(4), left, w - 4, axisFmt);
    const size = Math.min(14.5, bar / 2.2), g = svg.append('g').selectAll('g').data(rows.map((r, i) => ({ ...r, i }))).join('g').attr('class', 'col');
    flows.forEach((f, k) => {
      const fill = hatch(svg, f), bx = d => x(d.i) + (k - flows.length / 2) * (bar + 2) + 1;
      g.append('path').attr('class', `fill ${f}`).style('fill', d => d.partial ? fill : null).attr('d', d => {
        const a = y(0), b = y(d[f]), r = Math.min(4, Math.abs(a - b)), s = b < a ? 1 : -1, x0 = bx(d), x1 = x0 + bar;
        return `M${x0},${a}V${b + r * s}Q${x0},${b} ${x0 + r},${b}H${x1 - r}Q${x1},${b} ${x1},${b + r * s}V${a}Z`;
      });
      if (size >= 9.5) g.append('text').attr('class', 'colval').style('font-size', `${size}px`).attr('x', d => bx(d) + bar / 2).attr('y', d => y(d[f]) + (d[f] < 0 ? 16 : -7)).attr('text-anchor', 'middle').text(d => fmt(d[f]));
    });
    g.append('text').attr('class', 'tick strong').attr('x', d => x(d.i)).attr('y', height - 10).attr('text-anchor', 'middle').text(d => d.year);
    tipOn(g.append('rect').attr('fill', 'transparent').attr('x', d => x(d.i) - step / 2).attr('width', step).attr('height', height), tip);
  };
}

/** One small column chart of annual rates. All the panels share `domain`. */
export function miniColumns({ rows, flow, domain, active, fmt, tip, label, height = 150 }) {
  return (host, w) => {
    const svg = base(host, w, height, label), y = d3.scaleLinear(domain, [height - 34, 18]), step = w / rows.length, bar = Math.min(34, step - 8), fill = hatch(svg, flow);
    svg.append('line').attr('class', 'axis').attr('x2', w).attr('y1', y(0)).attr('y2', y(0));
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (d, i) => `translate(${step * (i + .5)},0)`).attr('class', d => d.year === active ? 'on' : 'off');
    g.append('rect').attr('class', `fill ${flow}`).style('fill', d => d.partial ? fill : null).attr('x', -bar / 2).attr('width', bar).attr('rx', 3).attr('y', d => Math.min(y(0), y(d.v))).attr('height', d => Math.max(1.5, Math.abs(y(d.v) - y(0))));
    g.append('text').attr('class', 'colval').style('font-size', `${Math.min(13.5, step / 3)}px`).attr('y', d => d.v < 0 ? y(d.v) + 13 : y(d.v) - 5).attr('text-anchor', 'middle').text(d => fmt(d.v));
    g.append('text').attr('class', 'tick').attr('y', height - 4).attr('text-anchor', 'middle').text(d => step > 36 ? d.year : `’${String(d.year).slice(2)}`);
    tipOn(g.append('rect').attr('fill', 'transparent').attr('x', -step / 2).attr('width', step).attr('height', height), tip);
  };
}

/** Columns with one value per year; the partial year is textured. rows: [{ year, value, partial }] */
export function countColumns({ rows, tip, label, height = 320 }) {
  return (host, w) => {
    const svg = base(host, w, height, label), y = d3.scaleLinear([0, d3.max(rows, d => d.value)], [height - 34, 34]), step = w / rows.length, bar = Math.min(84, step * .66), fill = hatch(svg, 'N');
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (d, i) => `translate(${step * (i + .5)},0)`);
    g.append('rect').attr('class', 'fill N').style('fill', d => d.partial ? fill : null).attr('x', -bar / 2).attr('width', bar).attr('rx', 4).attr('y', d => y(d.value)).attr('height', d => y(0) - y(d.value));
    g.append('text').attr('class', 'value').attr('y', d => y(d.value) - 10).attr('text-anchor', 'middle').text(d => d.value);
    g.append('text').attr('class', 'tick strong').attr('y', height - 10).attr('text-anchor', 'middle').text(d => d.year);
    svg.append('line').attr('class', 'axis').attr('x2', w).attr('y1', y(0)).attr('y2', y(0));
    tipOn(g.append('rect').attr('fill', 'transparent').attr('x', -step / 2).attr('width', step).attr('height', height), tip);
  };
}

/** Small line without axes. Missing years break it; a year alone is a dot. */
export function spark({ series, height = 64, label }) {
  return (host, w) => {
    const svg = base(host, w, height, label), all = series.flatMap(s => s.values).filter(v => v != null);
    const x = d3.scaleLinear([0, series[0].values.length - 1], [6, w - 6]), y = d3.scaleLinear([0, d3.max(all) || 1], [height - 6, 8]);
    for (const s of series) {
      svg.append('path').datum(s.values).attr('class', `line ${s.key}`).attr('d', d3.line().defined(v => v != null).x((v, i) => x(i)).y(v => y(v)));
      svg.append('g').selectAll('circle').data(s.values.map((v, i) => ({ v, i })).filter(d => d.v != null && s.values[d.i + 1] == null)).join('circle').attr('class', `dot ${s.key}`).attr('r', 4.5).attr('cx', d => x(d.i)).attr('cy', d => y(d.v));
    }
  };
}

/* World map ---------------------------------------------------------------------------------- */
// UN Comtrade codes that differ from the ISO numeric codes of the map geometry.
const MAP_ID = { 842: '840', 251: '250', 699: '356', 757: '756', 579: '578' };
const mapId = id => MAP_ID[id] || String(id).padStart(3, '0');
// Places too small for the map geometry, drawn as points: [longitude, latitude].
const POINTS = {
  702: [103.8, 1.35], 344: [114.2, 22.3], 446: [113.5, 22.1], 480: [57.6, -20.3], 470: [14.4, 35.9], 52: [-59.5, 13.2], 20: [1.6, 42.5], 48: [50.6, 26.1], 258: [-149.4, -17.7], 28: [-61.8, 17.1],
  234: [-6.9, 62], 776: [-175.2, -21.2], 60: [-64.8, 32.3], 678: [6.6, 0.2], 296: [173, 1.4], 500: [-62.2, 16.7], 132: [-23.6, 15.1], 882: [-172, -13.8], 670: [-61.2, 13.2], 690: [55.5, -4.6], 308: [-61.7, 12.1],
};
const zooms = {}; // the position of each map survives a filter change
let world = null;
function geometry(topo) {
  if (world) return world;
  const geo = window.topojson.feature(topo, topo.objects.countries);
  geo.features = geo.features.filter(f => f.id !== '010'); // Antarctica
  // Anchor of each country: the centre of its largest piece, so overseas territories do not move it.
  const anchor = new Map(geo.features.map(f => {
    const parts = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    return [f.id, d3.geoCentroid(d3.greatest(parts.map(coordinates => ({ type: 'Polygon', coordinates })), p => d3.geoArea(p)))];
  }));
  return world = { geo, anchor };
}
const locate = (topo, id) => POINTS[id] || geometry(topo).anchor.get(mapId(id));

/**
 * Interactive map: hover, select, zoom and drag.
 * values: Map(country_id -> { cls, ... }) · arcs: [{ from, to, value, cls }]
 */
export function worldMap({ topo, values = new Map(), tip, onSelect, selected, arcs = [], arcTip, zoomKey, label, ratio = .46, maxHeight = 620 }) {
  return (host, w) => {
    const height = Math.round(Math.min(maxHeight, Math.max(w * ratio, 200))), { geo } = geometry(topo);
    const byMap = new Map([...values].map(([id, v]) => [mapId(id), { ...v, id }]));
    const projection = d3.geoNaturalEarth1().fitExtent([[4, 4], [w - 4, height - 4]], geo), path = d3.geoPath(projection);
    const svg = base(host, w, height, label).attr('class', 'map'), view = svg.append('g');
    const select = v => { if (v && onSelect) { hideTip(); onSelect(v.id); } };
    view.append('g').selectAll('path').data(geo.features).join('path').attr('d', path)
      .attr('class', f => { const v = byMap.get(f.id); return `land ${v?.cls || 'none'} ${v && v.id === selected ? 'sel' : ''}`; })
      .style('cursor', f => onSelect && byMap.has(f.id) ? 'pointer' : null)
      .on('pointermove', (e, f) => showTip(tip(byMap.get(f.id), f.properties.name), e.clientX, e.clientY)).on('pointerleave', hideTip)
      .on('click', (e, f) => select(byMap.get(f.id)));
    view.selectAll('.land.sel').raise();
    const pts = view.append('g').selectAll('circle').data([...values].filter(([id, v]) => POINTS[id] && v.cls !== 'none').map(([id, v]) => ({ ...v, id }))).join('circle')
      .attr('class', d => `land point ${d.cls} ${d.id === selected ? 'sel' : ''}`).attr('transform', d => `translate(${projection(POINTS[d.id])})`).style('cursor', onSelect ? 'pointer' : null)
      .on('pointermove', (e, d) => showTip(tip(d), e.clientX, e.clientY)).on('pointerleave', hideTip).on('click', (e, d) => select(d));
    // Arcs curve upwards and end with a dot at the buyer.
    const width = d3.scaleSqrt([0, d3.max(arcs, d => d.value) || 1], [1, Math.max(6, w / 100)]);
    const drawn = arcs.map(d => ({ ...d, a: locate(topo, d.from), b: locate(topo, d.to) })).filter(d => d.a && d.b).map(d => {
      const [x0, y0] = projection(d.a), [x1, y1] = projection(d.b), len = Math.hypot(x1 - x0, y1 - y0);
      return { ...d, x1, y1, path: `M${x0},${y0}Q${(x0 + x1) / 2},${(y0 + y1) / 2 - Math.min(len * .42, height * .34)} ${x1},${y1}` };
    });
    const arc = view.append('g').attr('class', still() ? 'arcs' : 'arcs moving');
    const lines = arc.selectAll('.arc').data(drawn).join('path').attr('class', d => `arc ${d.cls}`).attr('d', d => d.path);
    const pulse = arc.selectAll('.pulse').data(drawn).join('path').attr('class', 'pulse').attr('d', d => d.path);
    const ends = arc.selectAll('circle').data(drawn).join('circle').attr('class', 'arc-end').attr('transform', d => `translate(${d.x1},${d.y1})`);
    if (arcTip) tipOn(lines, arcTip);
    let k = 1;
    const apply = tr => {
      k = tr.k;
      const s = Math.sqrt(k);
      view.attr('transform', tr); pts.attr('r', Math.max(4, w / 190) / s); ends.attr('r', 3 / s); lines.attr('stroke-width', d => width(d.value) / s); pulse.attr('stroke-width', 1.5 / s);
      svg.style('touch-action', k > 1 ? 'none' : 'pan-y').classed('zoomed', k > 1);
    };
    // Plain scrolling always moves the page; the map zooms with its buttons, Ctrl + wheel, double click or pinch.
    const zoom = d3.zoom().scaleExtent([1, 9]).translateExtent([[0, 0], [w, height]]).extent([[0, 0], [w, height]])
      .filter(e => e.type === 'wheel' ? e.ctrlKey : e.type === 'dblclick' || k > 1 || e.touches?.length > 1)
      .on('zoom', e => { const tr = e.transform; apply(tr); hideTip(); zooms[zoomKey] = { k: tr.k, x: tr.x / w, y: tr.y / w }; });
    svg.call(zoom); apply(d3.zoomIdentity);
    const old = zooms[zoomKey];
    if (old && old.k > 1) svg.call(zoom.transform, d3.zoomIdentity.translate(old.x * w, old.y * w).scale(old.k));
    const by = f => () => { const s = still() ? svg : svg.transition().duration(260); if (f) zoom.scaleBy(s, f); else zoom.transform(s, d3.zoomIdentity); };
    host.append(h('div', { class: 'zoom', role: 'group', 'aria-label': t('Map zoom') },
      h('button', { type: 'button', 'aria-label': t('Zoom in'), onclick: by(1.8) }, '+'), h('button', { type: 'button', 'aria-label': t('Zoom out'), onclick: by(1 / 1.8) }, '−'),
      h('button', { type: 'button', 'aria-label': t('Whole world'), onclick: by(0) }, '⤢')));
  };
}

/** Rank by year. rows: [{ id, name, ranks: [n|null], end }]; a break means that the country has no rank that year. */
export function bumpChart({ rows, years, limit = 10, flow, selected, active, onSelect, tip, label, noData, height = 520 }) {
  return (host, w) => {
    const svg = base(host, w, height, label), small = w < 560, ch = small ? 8 : 7.8, r = small ? 11 : 15;
    const longest = Math.max(...rows.filter(d => d.ranks.at(-1) && d.ranks.at(-1) <= limit).map(d => d.name.length)), right = Math.min(w * .46, longest * ch + (small ? 36 : 125));
    const x = d3.scalePoint(years, [24, w - right]), y = d3.scalePoint(d3.range(1, limit + 1), [58, height - 20]);
    if (years.includes(active)) svg.append('rect').attr('class', 'zone').attr('x', x(active) - r - 8).attr('width', r * 2 + 16).attr('height', height).attr('rx', 8);
    years.forEach(v => svg.append('text').attr('class', `tick ${v === active ? 'strong' : ''}`).attr('x', x(v)).attr('y', 20).attr('text-anchor', 'middle').text(small ? `’${String(v).slice(2)}` : v));
    const g = svg.append('g').selectAll('g').data([...rows].sort((a, b) => (a.id === selected) - (b.id === selected))).join('g').attr('class', d => `bump ${flow} ${d.id === selected ? 'on' : ''}`).style('cursor', 'pointer').on('click', (e, d) => { hideTip(); onSelect(d.id); });
    const pts = d => d.ranks.map((v, i) => ({ v: v && v <= limit ? v : null, i, year: years[i] }));
    g.append('path').attr('class', 'bump-line').attr('d', d => d3.line().defined(p => p.v != null).x(p => x(p.year)).y(p => y(p.v)).curve(d3.curveBumpX)(pts(d)));
    g.each(function (d) {
      const s = d3.select(this), list = pts(d).filter(p => p.v != null), last = list.at(-1);
      const c = s.selectAll('.stop').data(list).join('g').attr('class', 'stop').attr('transform', p => `translate(${x(p.year)},${y(p.v)})`);
      c.append('circle').attr('r', r);
      c.append('text').attr('dy', '.35em').attr('text-anchor', 'middle').style('font-size', `${small ? 11 : 14}px`).text(p => p.v);
      c.on('pointermove', (e, p) => showTip(tip(d, p.i), e.clientX, e.clientY)).on('pointerleave', hideTip);
      if (!last) return;
      if (last.i === years.length - 1) {
        const name = s.append('text').attr('class', 'bump-name').attr('x', x(last.year) + r + 13).attr('y', y(last.v)).attr('dy', '.35em').text(cut(d.name, right - (small ? 24 : 122), ch));
        if (!small) name.append('tspan').attr('class', 'dim').attr('dx', 9).text(d.end);
      } else if (d.ranks[last.i + 1] == null) { // left the ranking for lack of data, not for lower trade
        s.append('line').attr('class', 'bump-gone').attr('x1', x(last.year) + r).attr('x2', x(last.year) + r + 22).attr('y1', y(last.v)).attr('y2', y(last.v));
        svg.append('text').attr('class', 'bump-gone-label').attr('x', x(last.year) + r + 4).attr('y', y(last.v) + y.step() / 2 + 5).text(`${d.name}: ${noData}`);
      }
    });
  };
}

/** Market size (log) against growth; the area of each bubble is the change in dollars. */
export function bubbleChart({ rows, flow, fmtX, fmtY, tip, onSelect, selected, reference, xLabel, yLabel, label, height = 560 }) {
  return (host, w) => {
    const svg = base(host, w, height, label), m = { t: 34, r: 20, b: 50, l: 52 }, small = w < 560;
    const x = d3.scaleLog([d3.min(rows, d => d.now) * .85, d3.max(rows, d => d.now) * 1.5], [m.l + 10, w - m.r]);
    const lo = Math.max(-40, Math.min(-5, d3.min(rows, d => d.pct))), hi = Math.min(60, Math.max(10, d3.max(rows, d => d.pct))), y = d3.scaleLinear([lo * 1.15, hi * 1.08], [height - m.b, m.t]).clamp(true);
    const r = d3.scaleSqrt([0, d3.max(rows, d => Math.abs(d.gain))], [3, small ? 26 : 44]);
    svg.append('rect').attr('class', 'below').attr('x', m.l).attr('width', w - m.l - 4).attr('y', y(0)).attr('height', height - m.b - y(0));
    grid(svg, y, y.ticks(6), m.l, w - 4, fmtY);
    const marks = [1, 2, 5].flatMap(a => d3.range(7, 12).map(e => a * 10 ** e)).filter(v => v >= x.domain()[0] && v <= x.domain()[1] && (!small || String(v)[0] === '1'));
    for (const v of marks) {
      svg.append('line').attr('class', 'grid').attr('x1', x(v)).attr('x2', x(v)).attr('y1', m.t).attr('y2', height - m.b);
      svg.append('text').attr('class', 'tick').attr('x', x(v)).attr('y', height - m.b + 19).attr('text-anchor', 'middle').text(fmtX(v));
    }
    svg.append('text').attr('class', 'axis-title').attr('x', w - 4).attr('y', height - 6).attr('text-anchor', 'end').text(xLabel);
    svg.append('text').attr('class', 'axis-title').attr('x', 0).attr('y', 14).text(yLabel);
    const pts = [...rows].sort((a, b) => Math.abs(b.gain) - Math.abs(a.gain)).map(d => ({ ...d, x: x(d.now), y: y(d.pct), r: r(Math.abs(d.gain)) })), placed = [];
    if (reference) {
      const ry = y(reference.value), tw = reference.label.length * 7.2;
      svg.append('line').attr('class', 'ref').attr('x1', m.l).attr('x2', w - 4).attr('y1', ry).attr('y2', ry);
      placed.push({ x: m.l, y: ry - 20, w: tw, h: 18 });
    }
    const g = svg.append('g').selectAll('circle').data(pts).join('circle').attr('class', d => `bubble ${d.gain < 0 ? 'down' : flow} ${d.id === selected ? 'sel' : ''}`).attr('cx', d => d.x).attr('cy', d => d.y).attr('r', d => d.r).on('click', (e, d) => { hideTip(); onSelect(d.id); });
    tipOn(g, tip);
    if (reference) svg.append('text').attr('class', 'ref-label').attr('x', m.l + 6).attr('y', y(reference.value) - 7).text(reference.label);
    for (const d of [...pts].sort((a, b) => (b.id === selected) - (a.id === selected)).slice(0, small ? 10 : 26)) {
      const size = d.r > 26 ? 15 : 13.5, tw = d.name.length * size * .55, inside = d.r * 1.75 > tw;
      for (const [dx, dy, anchor] of inside ? [[0, 0, 'middle']] : [[d.r + 5, 0, 'start'], [-d.r - 5, 0, 'end'], [0, -d.r - 9, 'middle'], [0, d.r + 10, 'middle']]) {
        const b = { x: d.x + dx - (anchor === 'end' ? tw : anchor === 'middle' ? tw / 2 : 0), y: d.y + dy - 8, w: tw, h: 16 };
        const clear = p => p === d || p.r < 10 || Math.hypot(Math.max(b.x, Math.min(p.x, b.x + b.w)) - p.x, Math.max(b.y, Math.min(p.y, b.y + b.h)) - p.y) > p.r - 2;
        if (!inside && (b.x < m.l || b.x + b.w > w - 2 || b.y < 16 || b.y + b.h > height - m.b || !pts.every(clear))) continue;
        if (placed.some(q => b.x < q.x + q.w && b.x + b.w > q.x && b.y < q.y + q.h && b.y + b.h > q.y)) continue;
        placed.push(b);
        svg.append('text').attr('class', `bubble-label ${inside ? 'in' : ''}`).style('font-size', `${size}px`).attr('x', d.x + dx).attr('y', d.y + dy).attr('dy', '.35em').attr('text-anchor', anchor).text(d.name);
        break;
      }
    }
  };
}

/** Before and after on one scale: hollow point = before, solid point = now. */
export function dumbbell({ rows, flow, fmt, text, tip, onSelect, label, rowHeight = 56 }) {
  return (host, w) => {
    const height = rows.length * rowHeight + 26, svg = base(host, w, height, label), x = d3.scaleLinear([0, d3.max(rows, d => Math.max(d.now, d.before))], [8, w - 12]).nice(4);
    for (const v of x.ticks(3)) {
      svg.append('line').attr('class', v ? 'grid' : 'axis').attr('x1', x(v)).attr('x2', x(v)).attr('y1', 4).attr('y2', height - 24);
      svg.append('text').attr('class', 'tick').attr('x', x(v)).attr('y', height - 6).attr('text-anchor', v ? x(v) > w - 24 ? 'end' : 'middle' : 'start').text(fmt(v));
    }
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('class', `bell ${flow}`).attr('transform', (d, i) => `translate(0,${i * rowHeight})`).style('cursor', 'pointer').on('click', (e, d) => { hideTip(); onSelect(d.id); });
    g.append('rect').attr('class', 'bell-hit').attr('width', w).attr('height', rowHeight - 4).attr('rx', 5);
    g.append('text').attr('class', 'bell-name').attr('x', 8).attr('y', 20).text(d => d.name);
    g.append('text').attr('class', 'value').attr('x', w - 10).attr('y', 20).attr('text-anchor', 'end').text(text);
    g.append('line').attr('class', 'bell-line').attr('x1', d => x(d.before)).attr('x2', d => x(d.now)).attr('y1', 37).attr('y2', 37);
    g.append('circle').attr('class', 'bell-old').attr('r', 5.5).attr('cx', d => x(d.before)).attr('cy', 37);
    g.append('circle').attr('class', 'bell-new').attr('r', 7).attr('cx', d => x(d.now)).attr('cy', 37);
    tipOn(g, tip);
  };
}

/** Horizontal bars, one row each: name and tag above, bar and value below, so long names fit on a phone.
    rows: [{ name, value, lead }]. A null value has no bar and shows `none` in its place, never a zero. */
export function shareBars({ rows, flow, text, tag, none, tip, label, rowHeight = 62 }) {
  return (host, w) => {
    const height = rows.length * rowHeight, svg = base(host, w, height, label), room = Math.min(w * .5, 14 + 9 * d3.max(rows, d => d.value == null ? 0 : text(d).length)); // room for the longest value
    const x = d3.scaleLinear([0, d3.max(rows, d => d.value) || 1], [0, w - room - 16]);
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('class', d => `share ${flow}${d.lead ? ' lead' : ''}`).attr('transform', (d, i) => `translate(0,${i * rowHeight})`);
    g.append('rect').attr('class', 'share-hit').attr('width', w).attr('height', rowHeight - 4).attr('rx', 5);
    g.append('text').attr('class', 'share-tag').attr('x', w - 8).attr('y', 20).attr('text-anchor', 'end').text(d => tag(d));
    g.append('text').attr('class', 'share-name').attr('x', 8).attr('y', 20).text(d => cut(d.name, w - 28 - tag(d).length * 7.4, 8.6));
    const bar = d => Math.max(2, x(d.value));
    g.filter(d => d.value != null).append('rect').attr('class', 'share-bar').attr('x', 8).attr('y', 30).attr('height', 17).attr('rx', 3).attr('width', bar);
    g.append('text').attr('class', d => d.value == null ? 'value na' : 'value').attr('x', d => d.value == null ? 8 : 18 + bar(d)).attr('y', 44).text(d => d.value == null ? none : text(d));
    tipOn(g, tip);
  };
}

/** rows: [{ id, name, value, cls, lines: [text] }]. Labels shrink, wrap or disappear with the size of the cell. */
export function treemap({ rows, tip, onSelect, selected, label, height = 480, max = 30 }) {
  return (host, w) => {
    const svg = base(host, w, height, label), root = d3.treemap().size([w, height]).paddingInner(3).round(true)(d3.hierarchy({ children: rows }).sum(d => d.value).sort((a, b) => b.value - a.value));
    const g = svg.append('g').selectAll('g').data(root.leaves()).join('g').attr('class', d => `cell ${d.data.cls} ${d.data.id === selected ? 'sel' : ''}`).attr('transform', d => `translate(${d.x0},${d.y0})`)
      .style('cursor', onSelect ? 'pointer' : null).on('click', (e, d) => { if (onSelect && d.data.id != null) { hideTip(); onSelect(d.data.id); } });
    g.append('rect').attr('width', d => Math.max(0, d.x1 - d.x0)).attr('height', d => Math.max(0, d.y1 - d.y0)).attr('rx', 4);
    tipOn(g, d => tip(d.data));
    g.each(function (d) {
      const cw = d.x1 - d.x0 - 18, ch = d.y1 - d.y0 - 12, s = d3.select(this);
      for (let size = Math.min(max, Math.max(13.5, Math.sqrt(Math.max(0, cw * ch)) / 6.5)); size >= 11.5; size -= 1) {
        const room = cw / (size * .56), lines = wrap(d.data.name, room);
        const sub = Math.max(12.5, size * .64), need = lines.length * size * 1.12;
        if (lines.some(l => l.length > room) || need > ch) continue;
        lines.forEach((l, i) => s.append('text').attr('class', 'cell-name').style('font-size', `${size}px`).attr('x', 10).attr('y', 6 + size * (i * 1.12 + .9)).text(l));
        let y = 8 + need;
        for (const l of d.data.lines) {
          if (y + sub * 1.25 > ch + 3 || l.length * sub * .54 > cw) break;
          y += sub * 1.25;
          s.append('text').attr('class', 'cell-sub').style('font-size', `${sub}px`).attr('x', 10).attr('y', y).text(l);
        }
        return;
      }
      const size = 14, room = ch / (size * .56), lines = wrap(d.data.name, room), wide = lines.length * size * 1.15; // tall and narrow: written upwards
      if (wide > cw + 12 || lines.some(l => l.length > room)) return;
      lines.forEach((l, i) => s.append('text').attr('class', 'cell-name').style('font-size', `${size}px`).attr('transform', `translate(${(d.x1 - d.x0 - wide) / 2 + size * (i * 1.15 + .95)},${d.y1 - d.y0 - 8}) rotate(-90)`).text(l));
    });
  };
}

/**
 * Sankey with two or three columns. nodes: [{ key, col, id, name }], links: [{ s, t, value, cls }].
 * Hovering a country isolates its routes; selecting it filters the page.
 */
export function sankey({ nodes, links, fmt, tip, onSelect, label, height = 620 }) {
  return (host, w) => {
    const svg = base(host, w, height, label), small = w < 620, bar = small ? 8 : 14, head = nodes.some(n => n.middle) ? 40 : 6, gap = small ? 10 : 12, min = small ? 32 : 24;
    const N = new Map(nodes.map(n => [n.key, { ...n, in: 0, out: 0 }]));
    for (const l of links) { N.get(l.s).out += l.value; N.get(l.t).in += l.value; }
    const all = [...N.values()], last = d3.max(all, n => n.col), room = height - head - 8;
    for (const n of all) n.v = Math.max(n.in, n.out);
    const cols = d3.range(last + 1).map(c => all.filter(n => n.col === c).sort((a, b) => b.v - a.v)).filter(c => c.length);
    // Every country keeps enough height for its label, so the scale is the largest one that still fits.
    const used = (list, k) => d3.sum(list, n => Math.max(min, n.v * k)) + gap * (list.length - 1);
    let k = d3.min(cols, list => room / d3.sum(list, n => n.v));
    for (let i = 0; i < 400 && cols.some(list => used(list, k) > room); i++) k *= .985;
    const side = small ? Math.min(118, w * .31) : Math.min(w * .28, Math.max(150, d3.max(all.filter(n => !n.middle), n => Math.min(17, n.name.length)) * 8.2 + 78)), x = n => n.middle ? (w - bar) / 2 : n.col === 0 ? side : w - side - bar;
    for (const list of cols) {
      let y = head + (room - used(list, k)) / 2;
      for (const n of list) { n.box = Math.max(min, n.v * k); n.h = n.v * k; n.top = y; n.y = y + (n.box - n.h) / 2; y += n.box + gap; }
    }
    const L = links.map(l => ({ ...l, a: N.get(l.s), b: N.get(l.t), w: l.value * k }));
    for (const n of all) {
      let y = n.y + (n.h - n.out * k) / 2;
      for (const l of L.filter(q => q.a === n).sort((p, q) => p.b.y - q.b.y)) { l.y0 = y + l.w / 2; y += l.w; }
      y = n.y + (n.h - n.in * k) / 2;
      for (const l of L.filter(q => q.b === n).sort((p, q) => p.a.y - q.a.y)) { l.y1 = y + l.w / 2; y += l.w; }
    }
    const ribbons = svg.append('g').selectAll('path').data([...L].sort((a, b) => b.w - a.w)).join('path').attr('class', l => `ribbon ${l.cls}`).attr('stroke-width', l => Math.max(1.5, l.w - 1))
      .attr('d', l => { const a = x(l.a) + bar, b = x(l.b), mid = (a + b) / 2; return `M${a},${l.y0}C${mid},${l.y0} ${mid},${l.y1} ${b},${l.y1}`; });
    const values = svg.append('g').selectAll('text').data(small ? [] : L.filter(l => l.w >= 15 && !l.b.middle)).join('text').attr('class', 'ribbon-value').attr('x', l => x(l.b) - 9).attr('y', l => l.y1).attr('dy', '.35em').attr('text-anchor', 'end').text(l => fmt(l.value));
    const isolate = test => { ribbons.classed('dim', l => !!test && !test(l)).classed('lit', l => !!test && test(l)); values.classed('dim', l => !!test && !test(l)); };
    ribbons.on('pointermove', (e, l) => { isolate(q => q === l); showTip(tip(l), e.clientX, e.clientY); }).on('pointerleave', () => { isolate(null); hideTip(); });
    const g = svg.append('g').selectAll('g').data(all).join('g').style('cursor', 'pointer').on('pointerenter', (e, n) => isolate(l => l.a === n || l.b === n)).on('pointerleave', () => isolate(null)).on('click', (e, n) => onSelect(n.id));
    g.append('rect').attr('fill', 'transparent').attr('x', n => n.col === 0 && !n.middle ? 0 : x(n)).attr('width', n => n.middle ? bar : side + bar).attr('y', n => n.top).attr('height', n => n.box);
    g.append('rect').attr('class', n => `node ${n.cls || ''}`).attr('x', x).attr('width', bar).attr('y', n => n.y).attr('height', n => Math.max(2, n.h)).attr('rx', 3);
    g.each(function (n) {
      const s = d3.select(this), cy = n.y + n.h / 2, val = fmt(n.v), space = side - 14;
      if (n.middle) { s.append('text').attr('class', 'node-name big').attr('x', w / 2).attr('y', n.y - 14).attr('text-anchor', 'middle').text(n.name); return; }
      const right = n.col !== 0, tx = right ? x(n) + bar + 10 : x(n) - 10, anchor = right ? 'start' : 'end';
      if (small || n.box >= 40) {
        s.append('text').attr('class', 'node-name').attr('x', tx).attr('y', cy - 2).attr('text-anchor', anchor).text(cut(n.name, space, small ? 8.6 : 8));
        s.append('text').attr('class', 'node-value').attr('x', tx).attr('y', cy + 15).attr('text-anchor', anchor).text(val);
      } else {
        const line = s.append('text').attr('x', tx).attr('y', cy).attr('dy', '.35em').attr('text-anchor', anchor);
        line.append('tspan').attr('class', 'node-name').text(cut(n.name, space - val.length * 7.4 - 8, 8));
        line.append('tspan').attr('class', 'node-value').attr('dx', 7).text(val);
      }
    });
  };
}

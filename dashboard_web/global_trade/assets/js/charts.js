// SVG charts drawn with D3. Colours come from CSS classes so both themes share one code path.
import { t } from './i18n.js';
import { showTip, hideTip, tipRows } from './ui.js';
import { monthLabel, MONTHS } from './format.js';
const d3 = window.d3;

const base = (host, w, height, label) => d3.select(host).append('svg')
  .attr('width', w).attr('height', height).attr('viewBox', `0 0 ${w} ${height}`).attr('role', 'img').attr('aria-label', label);

/**
 * Monthly line chart with crosshair. Nulls break the line.
 * series: [{ key, label, values: [{ p, v, n }] }], bands: [{ from, to, label }]
 */
export function lineChart({ series, fmt, axisFmt = fmt, height = 280, bands = [], label, tipNote, unitN }) {
  return (host, w) => {
    const periods = series[0].values.map(d => d.p), n = periods.length;
    const longest = (list, min, pad) => Math.max(min, Math.ceil(Math.max(0, ...list.map(v => v.length)) * 6.8) + pad);
    const m = { t: 18, r: series.length > 1 && w > 520 ? longest(series.map(s => s.label), 66, 12) : 14, b: 26, l: 54 };
    const svg = base(host, w, height, t`${label}. Use the Table button for exact values.`).attr('tabindex', 0);
    const vals = series.flatMap(s => s.values.map(d => d.v)).filter(v => v != null);
    const y = d3.scaleLinear([Math.min(0, d3.min(vals) ?? 0), Math.max(0, d3.max(vals) ?? 1) * 1.04], [height - m.b, m.t]).nice(5);
    m.l = longest(y.ticks(5).map(d => axisFmt(d)), 54, 10);
    const x = d3.scaleLinear([0, Math.max(1, n - 1)], [m.l, w - m.r]);
    const step = x(1) - x(0);

    for (const b of bands) {
      const i = periods.findIndex(p => p >= b.from), j = periods.findLastIndex(p => p <= b.to);
      if (i < 0 || j < i) continue;
      const x0 = Math.max(m.l, x(i) - step / 2), x1 = Math.min(w - m.r, x(j) + step / 2);
      svg.append('rect').attr('class', `band-bg ${b.cls || ''}`).attr('x', x0).attr('width', x1 - x0).attr('y', 2).attr('height', height - m.b - 2);
      if (x1 - x0 > b.label.length * 6.7) svg.append('text').attr('class', 'tick').attr('x', x0 + 6).attr('y', 14).text(b.label);
    }
    svg.append('g').selectAll('g').data(y.ticks(5)).join('g').attr('transform', d => `translate(0,${y(d)})`).call(g => {
      g.append('line').attr('class', d => d === 0 ? 'axis' : 'grid').attr('x1', m.l).attr('x2', w - m.r);
      g.append('text').attr('class', 'tick').attr('x', m.l - 8).attr('dy', '.32em').attr('text-anchor', 'end').text(d => axisFmt(d));
    });
    const every = [1, 2, 3, 6, 12].find(k => step * k > (n > 14 ? 52 : 34)) || 12;
    periods.forEach((p, i) => {
      if ((p % 100 - 1) % every) return;
      svg.append('text').attr('class', 'tick').attr('x', x(i)).attr('y', height - 8).attr('text-anchor', 'middle')
        .text(n > 14 && p % 100 === 1 ? (step * 12 < 56 ? String(Math.floor(p / 100)) : t`Jan ${Math.floor(p / 100)}`) : MONTHS[p % 100 - 1]);
    });

    const line = d3.line().defined(d => d.v != null).x((d, i) => x(i)).y(d => y(d.v));
    for (const s of series) {
      svg.append('path').datum(s.values).attr('class', `line ${s.key}`).attr('d', line);
      // A value without neighbours has no segment: show it as a dot.
      svg.append('g').selectAll('circle')
        .data(s.values.map((d, i) => ({ ...d, i })).filter(d => d.v != null && s.values[d.i - 1]?.v == null && s.values[d.i + 1]?.v == null))
        .join('circle').attr('class', `dot ${s.key}`).attr('r', 4).attr('cx', d => x(d.i)).attr('cy', d => y(d.v));
    }
    if (m.r > 20) {
      const ends = series.map(s => { const i = s.values.findLastIndex(d => d.v != null); return i < 0 ? null : { s, i, y: y(s.values[i].v) }; }).filter(Boolean);
      if (ends.length > 1 && Math.abs(ends[0].y - ends[1].y) > 14) for (const e of ends)
        svg.append('text').attr('class', 'endlabel').attr('x', x(e.i) + 8).attr('y', e.y).attr('dy', '.32em').text(e.s.label);
    }

    const cross = svg.append('g').style('display', 'none');
    cross.append('line').attr('class', 'cross').attr('y1', m.t).attr('y2', height - m.b);
    const dots = series.map(s => cross.append('circle').attr('class', `dot ${s.key}`).attr('r', 4.5));
    let at = n - 1;
    const focus = (i, cx, cy) => {
      at = Math.max(0, Math.min(n - 1, i));
      cross.style('display', null).select('line').attr('x1', x(at)).attr('x2', x(at));
      series.forEach((s, k) => {
        const v = s.values[at].v;
        dots[k].style('display', v == null ? 'none' : null).attr('cx', x(at)).attr('cy', v == null ? 0 : y(v));
      });
      const r = svg.node().getBoundingClientRect();
      const rows = series.flatMap(s => {
        const d = s.values[at], out = [[s.label, fmt(d.v), s.key]];
        if (unitN && d.n != null) out.push([unitN, String(d.n)]);
        return out;
      });
      showTip(tipRows(monthLabel(periods[at]), rows, tipNote && tipNote(periods[at])), cx ?? r.left + x(at), cy ?? r.top + m.t);
    };
    const out = () => { cross.style('display', 'none'); hideTip(); };
    svg.on('pointermove', e => focus(Math.round(x.invert(d3.pointer(e)[0])), e.clientX, e.clientY)).on('pointerleave', out).on('blur', out)
      .on('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); focus(at + d); } });
  };
}

/** Sparkline of a series relative to its own mean, on a common 60%-140% scale so rows can be compared. */
export function sparkline(values, cls, w = 120, height = 28) {
  const svg = d3.create('svg').attr('width', w).attr('height', height).attr('aria-hidden', 'true').attr('class', 'spark');
  const mean = d3.mean(values.filter(v => v != null));
  if (mean) {
    const x = d3.scaleLinear([0, values.length - 1], [2, w - 2]), y = d3.scaleLinear([.6, 1.4], [height - 2, 2]).clamp(true);
    svg.append('line').attr('class', 'grid').attr('x1', 0).attr('x2', w).attr('y1', y(1)).attr('y2', y(1));
    svg.append('path').datum(values).attr('class', `line ${cls}`).attr('d', d3.line().defined(v => v != null).x((v, i) => x(i)).y(v => y(v / mean)));
  }
  return svg.node();
}

/** Market matrix: import size (log) vs growth. Out-of-range growth is pinned to the edge and labelled with its real value. */
export function scatter({ rows, size, growth, refX, refY, highlighted, selected, onSelect, fmtX, fmtY, tip, height = 460, label, refXLabel, refYLabel }) {
  return (host, w) => {
    const m = { t: 22, r: 18, b: 46, l: 54 };
    const svg = base(host, w, height, t`${label}. The same markets are listed in the table below.`);
    const xs = rows.map(size), ys = rows.map(growth);
    const x = d3.scaleLog([d3.min(xs) * .7, d3.max(xs) * 1.6], [m.l, w - m.r]);
    const lo = Math.min(-5, Math.max(-40, d3.min(ys))), hi = Math.max(5, Math.min(60, d3.max(ys)));
    const y = d3.scaleLinear([lo - 4, hi + 4], [height - m.b, m.t]);
    const clamp = v => Math.max(lo - 1, Math.min(hi + 1, v));

    svg.append('g').selectAll('g').data(y.ticks(6)).join('g').attr('transform', d => `translate(0,${y(d)})`).call(g => {
      g.append('line').attr('class', d => d === 0 ? 'axis' : 'grid').attr('x1', m.l).attr('x2', w - m.r);
      g.append('text').attr('class', 'tick').attr('x', m.l - 8).attr('dy', '.32em').attr('text-anchor', 'end').text(d => fmtY(d, 0));
    });
    const decades = d3.range(Math.ceil(Math.log10(x.domain()[0])), Math.floor(Math.log10(x.domain()[1])) + 1).map(e => 10 ** e);
    const narrow = decades.length > 1 && x(decades[1]) - x(decades[0]) < Math.max(...decades.map(d => fmtX(d, 0).length)) * 6.8 + 8;
    svg.append('g').selectAll('g').data(decades).join('g').attr('transform', d => `translate(${x(d)},0)`).call(g => {
      g.append('line').attr('class', 'grid').attr('y1', m.t).attr('y2', height - m.b);
      g.append('text').attr('class', 'tick').attr('y', height - m.b + 16).attr('text-anchor', 'middle').text((d, i) => narrow && i % 2 ? '' : fmtX(d, 0))
        .filter(d => x(d) + fmtX(d, 0).length * 3.6 > w).attr('text-anchor', 'end').attr('dx', m.r - 2);
    });
    svg.append('text').attr('class', 'axis-title').attr('x', w - m.r).attr('y', height - 6).attr('text-anchor', 'end').text(t('Annual imports (USD) →'));
    svg.append('text').attr('class', 'axis-title').attr('x', 2).attr('y', 11).text(t('↑ Change in imports vs previous year'));

    const placed = [];
    const fits = b => b.x > m.l - 2 && b.x + b.w < w - 2 && b.y > 12 && b.y + b.h < height - m.b
      && !placed.some(q => b.x < q.x + q.w && b.x + b.w > q.x && b.y < q.y + q.h && b.y + b.h > q.y);
    svg.append('line').attr('class', 'ref').attr('x1', x(refX)).attr('x2', x(refX)).attr('y1', m.t).attr('y2', height - m.b);
    svg.append('text').attr('class', 'ref-label').attr('x', Math.min(x(refX) + 5, w - refXLabel.length * 6.8 - 4)).attr('y', height - m.b - 6).text(refXLabel);
    placed.push({ x: x(refX), y: height - m.b - 18, w: refXLabel.length * 6.6, h: 16 });
    svg.append('line').attr('class', 'ref').attr('x1', m.l).attr('x2', w - m.r).attr('y1', y(refY)).attr('y2', y(refY));
    svg.append('text').attr('class', 'ref-label').attr('x', w - m.r).attr('y', y(refY) - 5).attr('text-anchor', 'end').text(refYLabel);
    placed.push({ x: w - m.r - refYLabel.length * 6.6, y: y(refY) - 17, w: refYLabel.length * 6.6, h: 16 });

    const pts = rows.map(r => ({ r, x: x(size(r)), y: y(clamp(growth(r))), off: growth(r) !== clamp(growth(r)), on: highlighted(r), sel: selected === r.country_id }))
      .sort((a, b) => (a.sel - b.sel) || (a.on - b.on));
    const g = svg.append('g').selectAll('path').data(pts).join('path')
      .attr('class', d => `pt ${d.on ? 'on' : 'off'} ${d.sel ? 'sel' : ''}`)
      .attr('transform', d => `translate(${d.x},${d.y})${d.off && growth(d.r) < 0 ? ' rotate(180)' : ''}`)
      .attr('d', d => d.off ? d3.symbol(d3.symbolTriangle, 76)() : d3.symbol(d3.symbolCircle, d.sel ? 150 : 72)());
    for (const p of pts) placed.push({ x: p.x - 4, y: p.y - 4, w: 8, h: 8 });
    const order = pts.filter(p => p.on || p.sel).sort((a, b) => (b.sel - a.sel) || (b.off - a.off) || size(b.r) - size(a.r)).slice(0, w < 520 ? 9 : 24);
    for (const p of order) {
      const text = p.r.country_name.replace(/ \(.*\)/, '') + (p.off ? ` ${fmtY(growth(p.r), 0)}` : ''), tw = text.length * 6.8;
      // The largest market always deserves a name: it may also be written above its point.
      for (const side of size(p.r) === d3.max(xs) ? ['start', 'end', 'above'] : ['start', 'end']) {
        const up = side === 'above' ? 15 : 0, right = Math.min(p.x + 8, w - 4);
        const b = { x: side === 'start' ? p.x + 8 : up ? right - tw : p.x - 8 - tw, y: p.y - 7 - up, w: tw, h: up ? 11 : 14 };
        if (!fits(b)) continue;
        placed.push(b);
        svg.append('text').attr('class', `pt-label ${p.sel ? 'sel' : ''}`).attr('x', side === 'start' ? p.x + 8 : up ? right : p.x - 8).attr('y', p.y - up).attr('dy', '.35em').attr('text-anchor', up ? 'end' : side).text(text);
        break;
      }
    }
    // Nearest-point layer: easier to hit than individual markers.
    const del = d3.Delaunay.from(pts, d => d.x, d => d.y);
    const near = e => { const [a, b] = d3.pointer(e, svg.node()); const p = pts[del.find(a, b)]; return p && Math.hypot(p.x - a, p.y - b) < 28 ? p : null; };
    svg.on('pointermove', e => {
      const p = near(e);
      g.classed('hover', d => d === p); svg.style('cursor', p ? 'pointer' : null);
      if (p) showTip(tip(p.r), e.clientX, e.clientY); else hideTip();
    }).on('pointerleave', () => { g.classed('hover', false); hideTip(); })
      .on('click', e => { const p = near(e); if (p) { hideTip(); onSelect(p.r); } });
  };
}

// UN Comtrade reporter codes that differ from the ISO numeric codes used by the map geometry.
const MAP_ID = { 842: '840', 251: '250', 699: '356', 757: '756', 579: '578' };
const mapId = id => MAP_ID[id] || String(id).padStart(3, '0');

/** Choropleth. values: Map(country_id -> { value, name, ... }) */
export function choropleth({ topo, values, breaks, flow, tip, onSelect, label }) {
  return (host, w) => {
    const height = Math.round(Math.min(540, w * .5));
    const geo = window.topojson.feature(topo, topo.objects.countries);
    geo.features = geo.features.filter(f => f.id !== '010'); // Antarctica
    const byMap = new Map([...values].map(([id, v]) => [mapId(id), { id, ...v }]));
    const path = d3.geoPath(d3.geoNaturalEarth1().fitExtent([[2, 2], [w - 2, height - 2]], geo));
    const svg = base(host, w, height, label);
    const pat = svg.append('defs').append('pattern').attr('id', 'nodata').attr('width', 5).attr('height', 5).attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(45)');
    pat.append('rect').attr('width', 5).attr('height', 5).attr('class', 'nd-bg');
    pat.append('line').attr('y2', 5).attr('class', 'nd-line');
    svg.append('g').selectAll('path').data(geo.features).join('path').attr('d', path)
      .attr('class', f => { const v = byMap.get(f.id); return v?.value == null ? 'land none' : `land seq-${flow}-${d3.bisectRight(breaks, v.value)}`; })
      .style('cursor', f => byMap.has(f.id) ? 'pointer' : null)
      .on('pointermove', (e, f) => showTip(tip(byMap.get(f.id), f.properties.name), e.clientX, e.clientY)).on('pointerleave', hideTip)
      .on('click', (e, f) => { const v = byMap.get(f.id); if (v) { hideTip(); onSelect(v.id); } });
  };
}

/** Reporting presence by entity and month. rows: [{ id, name, cells: [0 none | 1 imports | 2 exports | 3 both] }] */
export function coverageMatrix({ rows, periods, onSelect }) {
  return (host, w) => {
    const lab = w < 520 ? 108 : 190, rowH = 18, top = 24, cell = (w - lab - 4) / periods.length, height = top + rows.length * rowH + 4;
    const svg = base(host, w, height, t('Months with data for each country'));
    periods.forEach((p, i) => { if (p % 100 === 1) svg.append('text').attr('class', 'tick').attr('x', lab + i * cell).attr('y', 14).text(Math.floor(p / 100)); });
    const state = [t('No data'), t('Imports only'), t('Exports only'), t('Imports and exports')];
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (d, i) => `translate(0,${top + i * rowH})`);
    const k = Math.floor(lab / 7.3);
    g.append('text').attr('class', 'rowname').attr('y', rowH / 2).attr('dy', '.32em').text(d => d.name.length > k ? d.name.slice(0, k - 1) + '…' : d.name);
    g.each(function (d) {
      const s = d3.select(this);
      for (let i = 0; i < periods.length;) { // run-length encoding keeps the SVG small
        let j = i + 1;
        while (j < periods.length && d.cells[j] === d.cells[i] && periods[j] % 100 !== 1) j++;
        s.append('rect').attr('class', `cov c${d.cells[i]}`).attr('x', lab + i * cell + .5).attr('width', Math.max(1, (j - i) * cell - 1)).attr('y', 3).attr('height', rowH - 6);
        i = j;
      }
    });
    const rowAt = e => rows[Math.floor((d3.pointer(e, svg.node())[1] - top) / rowH)];
    svg.on('pointermove', e => {
      const r = rowAt(e), i = Math.floor((d3.pointer(e, svg.node())[0] - lab) / cell);
      svg.style('cursor', r ? 'pointer' : null);
      if (!r) return hideTip();
      showTip(tipRows(r.name, i >= 0 && i < periods.length ? [[monthLabel(periods[i]), state[r.cells[i]]]] : []), e.clientX, e.clientY);
    }).on('pointerleave', hideTip).on('click', e => { const r = rowAt(e); if (r) { hideTip(); onSelect(r.id); } });
  };
}

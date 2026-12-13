// Shared interface building blocks: figures, tables, KPI strip, controls, tooltip and states.
import { t } from './i18n.js';
import { esc, NA } from './format.js';

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) el.append(c);
  return el;
}

/* Tooltip ------------------------------------------------------------- */
const tip = document.getElementById('tooltip');
export function showTip(html, x, y) {
  tip.innerHTML = html;
  tip.hidden = false;
  const b = tip.getBoundingClientRect(), pad = 14;
  let left = x + pad, top = y + pad;
  if (left + b.width > innerWidth - 8) left = x - b.width - pad;
  if (top + b.height > innerHeight - 8) top = y - b.height - pad;
  tip.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
}
export const hideTip = () => { tip.hidden = true; };
export const tipRows = (title, rows, note) => `<strong>${esc(title)}</strong>` +
  rows.map(([k, v, key]) => `<div class="tip-row"><span>${key ? `<i class="key ${key}"></i>` : ''}${esc(k)}</span><b>${esc(v)}</b></div>`).join('') +
  (note ? `<p>${esc(note)}</p>` : '');
addEventListener('scroll', hideTip, true);

/** Definition hint usable with mouse, touch and keyboard. */
export function hint(text) {
  const show = e => { const r = e.currentTarget.getBoundingClientRect(); showTip(`<p class="def">${esc(text)}</p>`, r.left, r.bottom - 6); };
  return h('button', { class: 'hint', type: 'button', 'aria-label': t`Definition: ${text}`, onmouseenter: show, onfocus: show, onclick: show, onmouseleave: hideTip, onblur: hideTip }, '?');
}

/* Responsive rendering ------------------------------------------------- */
export function responsive(host, draw) {
  let last = 0;
  const ro = new ResizeObserver(() => {
    if (!host.isConnected) { if (last) ro.disconnect(); return; }
    const w = Math.floor(host.clientWidth);
    if (!w || Math.abs(w - last) < 2) return;
    last = w; host.replaceChildren(); draw(host, w);
  });
  ro.observe(host);
}

/* Tables -------------------------------------------------------------- */
export function dataTable({ cols, rows, caption, onRow, selected, sort, onSort }) {
  const head = h('tr', {}, cols.map(c => {
    const active = sort && sort.key === c.key;
    const label = onSort ? h('button', { type: 'button', class: 'sort', onclick: () => onSort(c.key) }, c.label, active && h('span', { class: 'arrow', 'aria-hidden': 'true' }, sort.dir < 0 ? ' ↓' : ' ↑')) : c.label;
    return h('th', { scope: 'col', class: c.num ? 'num' : '', 'aria-sort': active ? (sort.dir < 0 ? 'descending' : 'ascending') : null }, label, c.hint && hint(c.hint));
  }));
  const body = rows.map(r => h('tr', { class: [onRow && 'clickable', selected && selected(r) && 'selected'].filter(Boolean).join(' '), onclick: onRow ? () => onRow(r) : null },
    cols.map((c, i) => {
      const v = c.fmt ? c.fmt(r[c.key], r) : r[c.key];
      const content = v == null ? NA : v;
      const cell = i === 0 && onRow ? h('button', { type: 'button', class: 'rowlink', onclick: e => { e.stopPropagation(); onRow(r); } }, content) : content;
      return h(i === 0 ? 'th' : 'td', { scope: i === 0 ? 'row' : null, class: [c.num && 'num', v === NA && 'na'].filter(Boolean).join(' ') }, cell);
    })));
  return h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': caption },
    h('table', {}, h('caption', { class: 'sr' }, caption), h('thead', {}, head), h('tbody', {}, body)));
}

export function downloadCSV(name, { cols, rows }) {
  const q = v => {
    if (v == null) return '';
    let s = String(v);
    if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = [cols.map(c => q(c.csv || c.label)).join(','), ...rows.map(r => cols.map(c => q(r[c.key])).join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' }));
  const a = h('a', { href: url, download: `${name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.csv` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* Disclosures keep their open state while filters redraw the page. */
const opened = new Set();
function remember(key, el) {
  el.open = opened.has(key);
  el.addEventListener('toggle', () => opened[el.open ? 'add' : 'delete'](key));
  return el;
}
export const about = (key, content, label = t('About these figures')) => remember(`about:${key}`, h('details', { class: 'about' }, h('summary', {}, label), h('div', {}, content)));

/* Storytelling: every section follows the same four questions ------------- */
export const step = n => h('h2', { class: 'step' }, [t('What is happening?'), t('How significant is it?'), t('What does the data show?'), t('Where can I look deeper?')][n - 1]);
/** Up to three findings: a claim, the figures behind it and, when useful, a way to continue. */
export const findings = items => h('ul', { class: 'findings' }, items.filter(Boolean).slice(0, 3).map(f =>
  h('li', {}, h('p', { class: 'claim' }, f.claim), f.support && h('p', {}, f.support), f.go && h('button', { type: 'button', class: 'link', onclick: f.go[1] }, f.go[0]))));

/* Figure: title, context line, chart, and its table twin. `title` states the conclusion and `name` identifies the
   figure in downloads; `fold` shows it collapsed, for secondary detail. ------- */
export function figure({ title, name = title, sub, legend, note, chart, draw, body, table, cls = '', controls, fold }) {
  const view = h('div', { class: 'fig-view' });
  let showTable = false;
  const paint = () => {
    view.replaceChildren();
    if (body) view.append(body); // already tabular: no chart/table switch
    else if (showTable) view.append(dataTable({ ...table, caption: name }));
    else if (draw) { const host = h('div', { class: 'chart' }); view.append(host); responsive(host, draw); }
    else { view.append(chart); for (const el of view.querySelectorAll('.chart')) if (el.draw) { el.replaceChildren(); responsive(el, el.draw); } } // charts placed inside a composition
  };
  const toggle = table && (draw || chart) && h('button', {
    type: 'button', class: 'mini', 'aria-pressed': 'false', 'aria-label': t`Show ${name} as a table`,
    onclick: e => { showTable = !showTable; e.currentTarget.textContent = showTable ? t('Chart') : t('Table'); e.currentTarget.setAttribute('aria-pressed', String(showTable)); hideTip(); paint(); },
  }, t('Table'));
  const csv = table && h('button', { type: 'button', class: 'mini', 'aria-label': t`Download ${name} as CSV`, onclick: () => downloadCSV(name, table) }, 'CSV');
  const head = h('div', { class: 'fig-title' }, h('h3', {}, title), sub && h('p', {}, sub)), tools = h('div', { class: 'fig-tools' }, toggle, csv);
  const content = [controls, legend && h('div', { class: 'legend' }, legend.map(([key, label]) => h('span', {}, h('i', { class: `key ${key}` }), label))),
    view, note && about(name, h('p', {}, note))];
  const el = fold ? remember(name, h('details', { class: `figure fold ${cls}` }, h('summary', {}, head), tools, content))
    : h('section', { class: `figure ${cls}` }, h('header', {}, head, tools), content);
  paint();
  return el;
}

/* KPI strip ------------------------------------------------------------ */
export const kpis = items => h('dl', { class: 'kpis', style: `--n:${items.length}` }, items.map(k =>
  h('div', { class: k.key ? `has-key ${k.key}` : '' },
    h('dt', {}, k.label, k.hint && hint(k.hint)),
    h('dd', { class: k.value === NA ? 'na' : '' }, k.value),
    h('dd', { class: 'ctx' }, k.ctx))));

/* Ranked bars ----------------------------------------------------------- */
export function barList({ rows, flow, onClick, empty = t('No records for this selection.') }) {
  if (!rows.length) return emptyState(empty);
  const max = Math.max(...rows.map(r => r.value));
  return h('ol', { class: `bars flow-${flow}` }, rows.map(r => {
    const inner = [
      h('span', { class: 'bar-label' }, h('span', { class: 'nm', title: r.label }, r.label), r.tag && h('em', {}, r.tag)),
      h('span', { class: 'bar-track' }, h('span', { class: 'bar-fill', style: `width:${Math.max(.4, r.value / max * 100)}%` })),
      h('span', { class: 'bar-value' }, r.text), h('span', { class: 'bar-aux' }, r.aux ?? '')];
    const over = e => showTip(r.tip, e.clientX, e.clientY);
    return h('li', {}, onClick && !r.static
      ? h('button', { type: 'button', class: 'bar', onclick: () => { hideTip(); onClick(r); }, onmousemove: over, onmouseleave: hideTip }, inner)
      : h('div', { class: 'bar', onmousemove: over, onmouseleave: hideTip }, inner));
  }));
}

/* States ---------------------------------------------------------------- */
export const emptyState = (text, action) => h('div', { class: 'empty' }, h('p', {}, text), action);
export const loading = text => h('div', { class: 'loading', role: 'status' }, h('div', { class: 'load-bar' }), h('p', {}, text));
export const errorState = (message, retry) => h('div', { class: 'empty error', role: 'alert' }, h('p', {}, h('strong', {}, t('This content could not be loaded. ')), message), h('button', { type: 'button', class: 'btn', onclick: retry }, t('Try again')));
export const notice = (...c) => h('div', { class: 'notice' }, ...c);
export const heading = (title, text, control) => h('div', { class: 'band' }, h('div', {}, h('h2', {}, title), text && h('p', {}, text)), control);

/* Controls ---------------------------------------------------------------- */
let uid = 0;
export function segmented({ label, options, value, onChange }) {
  const name = `seg${++uid}`;
  const el = h('fieldset', { class: 'seg' }, h('legend', {}, label), h('div', {}, options.map(o =>
    h('label', { class: o.cls || '' }, h('input', { type: 'radio', name, value: String(o.value), checked: String(o.value) === String(value), onchange: () => onChange(o.value) }), h('span', {}, o.label, o.sub && h('small', {}, o.sub))))));
  el.sync = v => el.querySelectorAll('input').forEach(i => { i.checked = i.value === String(v); });
  return el;
}
export function select({ label, options, value, onChange }) {
  const s = h('select', { onchange: e => onChange(e.target.value) }, options.map(o => h('option', { value: String(o.value) }, o.label)));
  s.value = String(value);
  const el = h('label', { class: 'field' }, h('span', {}, label), s);
  el.sync = v => { s.value = String(v); };
  return el;
}
export function search({ label, placeholder, value, onChange }) {
  let timer;
  const i = h('input', { type: 'search', placeholder, value: value || '', oninput: () => { clearTimeout(timer); timer = setTimeout(() => onChange(i.value.trim()), 160); } });
  const el = h('label', { class: 'field' }, h('span', {}, label), i);
  el.sync = v => { if (document.activeElement !== i) i.value = v || ''; };
  return el;
}

/** Searchable country selector (ARIA combobox). */
export function combobox({ label, options, value, onChange }) {
  const id = `cb${++uid}`;
  let current = value, active = 0, shown = [];
  const norm = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const nameOf = v => options.find(o => o.value === v)?.label ?? '';
  const list = h('ul', { class: 'cb-list', id, role: 'listbox', 'aria-label': label });
  list.hidden = true;
  const input = h('input', {
    type: 'text', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': id, 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false', value: nameOf(value),
    onfocus: () => { input.select(); open(''); }, onclick: () => { if (list.hidden) open(''); }, oninput: () => open(input.value), onblur: close,
    onkeydown: e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (list.hidden) open(''); else move(e.key === 'ArrowDown' ? 1 : -1); }
      else if (e.key === 'Enter' && !list.hidden && shown[active]) { e.preventDefault(); pick(shown[active].value); }
      else if (e.key === 'Escape') close();
    },
  });
  function paint() {
    list.replaceChildren(...(shown.length
      ? shown.map((o, i) => h('li', { role: 'option', id: `${id}-${i}`, class: i === active ? 'active' : '', 'aria-selected': String(o.value === current), onmousedown: e => { e.preventDefault(); pick(o.value); } }, o.label, o.sub && h('small', {}, o.sub)))
      : [h('li', { class: 'none' }, t('No matching entity in this dataset'))]));
    if (shown[active]) input.setAttribute('aria-activedescendant', `${id}-${active}`); else input.removeAttribute('aria-activedescendant');
    const li = list.children[active];
    if (li) list.scrollTop = li.offsetTop - list.clientHeight / 2;
  }
  function open(q) {
    shown = options.filter(o => norm(`${o.label} ${o.keywords || ''}`).includes(norm(q)));
    active = Math.max(0, q ? 0 : shown.findIndex(o => o.value === current));
    list.hidden = false; input.setAttribute('aria-expanded', 'true'); paint();
  }
  function move(d) { active = (active + d + shown.length) % (shown.length || 1); paint(); }
  function close() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); input.value = nameOf(current); }
  function pick(v) { current = v; close(); onChange(v); }
  const el = h('div', { class: 'field combo' }, h('label', {}, h('span', {}, label), input), list);
  el.sync = v => { current = v; if (list.hidden) input.value = nameOf(v); };
  return el;
}

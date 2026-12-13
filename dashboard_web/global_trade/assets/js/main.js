import { load, monthlyFile } from './data.js';
import { build } from './model.js';
import { t, lang, setLang, savedLang } from './i18n.js';
import { dateText, monthLabel } from './format.js';
import { loading, errorState, hideTip } from './ui.js';
import { TABS, controls, view, clampYear, RANKED } from './dashboard.js';

const $ = id => document.getElementById(id);
const DEFAULTS = { tab: 'overview', y: 2025, f: 'M', c: 0, basis: 'prev', unit: 'usd', n: 20 };
let state = { ...DEFAULTS }, model = null, filters = {}, drawnTab = null;

/* URL <-> state: filters live in the hash, so any view can be shared or bookmarked. */
function read() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?'), q = new URLSearchParams(query), next = { ...DEFAULTS };
  if (TABS.some(([id]) => id === path)) next.tab = path;
  if ([...model.years, model.partial].includes(Number(q.get('y')))) next.y = Number(q.get('y'));
  if (q.get('y') === 'all') next.y = 'all';
  if (model.places.has(Number(q.get('c')))) next.c = Number(q.get('c'));
  if ([10, 40].includes(Number(q.get('n')))) next.n = Number(q.get('n'));
  if (q.get('basis') === 'start') next.basis = 'start';
  if (q.get('unit') === 'index') next.unit = 'index';
  if (q.get('f') === 'X') next.f = 'X';
  return next;
}
function hash(s) {
  const q = new URLSearchParams();
  for (const k of ['y', 'f', 'c', 'basis', 'unit', 'n']) if (s[k] !== DEFAULTS[k]) q.set(k, s[k]);
  return `#/${s.tab}${q.size ? `?${q}` : ''}`;
}
const set = patch => { state = { ...state, ...patch }; history.replaceState(null, '', hash(state)); paint(); };
function go(tab, patch = {}) {
  state = { ...state, ...patch, tab };
  history.pushState(null, '', hash(state));
  paint();
  scrollTo({ top: 0, behavior: 'instant' });
}

/** Draws the active tab. The filter bar is rebuilt only when the tab changes, so the keyboard focus stays in place. */
function paint() {
  const { tab } = state, shown = { ...state, y: clampYear(model, tab, state.y) };
  hideTip();
  for (const a of $('nav').children) {
    a.href = hash({ ...state, tab: a.dataset.tab });
    if (a.dataset.tab !== tab) { a.removeAttribute('aria-current'); continue; }
    a.setAttribute('aria-current', 'page');
    $('nav').scrollTo({ left: a.offsetLeft - 16 });
  }
  if (drawnTab !== tab) {
    filters = controls(model, tab, set);
    $('filters').replaceChildren(...Object.values(filters));
    drawnTab = tab;
  }
  for (const [k, el] of Object.entries(filters)) el.sync(shown[k]);
  if (filters.basis) filters.basis.disabled = shown.y === model.partial; // the partial year is only comparable with the previous one
  if (shown.y === model.partial && RANKED.includes(tab) && !model.attached()) { // its ranking needs the monthly file, read once
    $('body').replaceChildren(loading(t('Loading dataset…')));
    monthlyFile(model.meta.generated_at).then(rows => { if (!model.attached()) model.attach(rows); paint(); }, e => { console.error(e); $('body').replaceChildren(errorState(e.message, paint)); });
    return;
  }
  const v = view(model, shown, { set, go }), body = $('body');
  $('title').textContent = v.title; $('sub').textContent = v.sub;
  document.title = `${t(TABS.find(([id]) => id === tab)[1])} · Beauty Market Intelligence`;
  $('band').className = v.night ? 'band night' : 'band';
  $('hero').replaceChildren(...[v.hero].filter(Boolean));
  body.style.minHeight = `${body.offsetHeight}px`; // charts are drawn one frame later: keep the scroll position meanwhile
  body.replaceChildren(...[v.body].flat(Infinity).filter(Boolean));
  requestAnimationFrame(() => requestAnimationFrame(() => { body.style.minHeight = ''; }));
}

let themeLabel = () => {};
function theme() {
  const btn = $('theme'), root = document.documentElement, dark = () => root.dataset.theme === 'dark';
  btn.addEventListener('click', () => {
    root.dataset.theme = dark() ? 'light' : 'dark';
    try { localStorage.setItem('bmi-theme', root.dataset.theme); } catch { /* storage may be blocked */ }
    themeLabel();
  });
  themeLabel = () => { btn.setAttribute('aria-label', dark() ? t('Use light theme') : t('Use dark theme')); btn.title = btn.getAttribute('aria-label'); };
}

/* Language: texts in index.html carry data-i18n; the rest is translated when it is drawn. */
function shell() {
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', t(el.dataset.i18nLabel));
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
  document.querySelector('meta[name=description]').content = t('International trade intelligence for the cosmetics and personal care industry, based on UN Comtrade data.');
  themeLabel();
  if (!model) return;
  $('asof').textContent = dateText(model.meta.generated_at);
  $('span').textContent = `${monthLabel(model.meta.start_period)} – ${monthLabel(model.meta.end_period)}`;
}
async function language(l) {
  if (l === lang) return;
  try { await setLang(l); } catch (e) { console.error(e); return; } // keep the current language if the texts cannot be downloaded
  shell();
  if (model) { drawnTab = null; paint(); }
}

async function start() {
  $('body').replaceChildren(loading(t('Loading dataset…')));
  try {
    model = build(await load());
    DEFAULTS.y = model.full;
    state = read();
    shell(); paint();
  } catch (e) {
    console.error(e);
    $('body').replaceChildren(errorState(e.message, start));
  }
}

for (const [id, label] of TABS) {
  const a = document.createElement('a');
  a.href = `#/${id}`; a.dataset.tab = id; a.dataset.i18n = label;
  a.addEventListener('click', e => { if (!model || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go(id); });
  $('nav').append(a);
}
addEventListener('popstate', () => { if (!model) return; state = read(); paint(); });
document.querySelector('.skip').addEventListener('click', e => { e.preventDefault(); $('title').focus(); });
for (const b of document.querySelectorAll('[data-lang]')) b.addEventListener('click', () => language(b.dataset.lang));
theme();
if (savedLang() !== 'en') await setLang(savedLang()).catch(console.error); // English remains if the texts cannot be downloaded
shell();
start();

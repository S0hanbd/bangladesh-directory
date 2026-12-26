import { contactLine } from './contact.js';
import { $, calm, get, h, icon, query } from './dom.js';
import { dotted } from './dots.js';
import { digits, getLang, setLang, t, TEXT } from './i18n.js';
import { placePicker } from './picker.js';
import { problem, setLabels } from './record.js';
import { startTour, welcome } from './tour.js';

const missing = { render() {
  document.title = `404 | ${t('brand')}`;
  $('view-missing').replaceChildren(h('div.inner', h('p.big-dots', dotted(digits('404'), { dot: 6 })), h('h1', t('notFound')), h('p.intro', t('notFoundWhy')), h('p.acts', h('a.solid', { href: '/', 'data-link': true }, t('toMap')), h('a.quiet', { href: '/search', 'data-link': true }, t('search')))));
} };
const VIEWS = { '/': ['map', () => import('./place.js')], '/search': ['search', () => import('./search.js')], '/download': ['download', () => import('./download.js')], '/about': ['about', () => import('./about.js')] };
const NAMES = [...Object.values(VIEWS).map(([v]) => v), 'missing'];
let current = '', turn = 0;

function texts() {
  document.documentElement.lang = getLang();
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-label]')) el.setAttribute('aria-label', t(el.dataset.label));
  $('lang').textContent = t('switchTo');
  $('lang').lang = getLang() === 'bn' ? 'en' : 'bn';
  $('sos').replaceChildren(icon('call'), h('span', t('emergency')), h('b', digits('999')));
  $('brand').replaceChildren(...dotted(t('brand'), { px: getLang() === 'bn' ? 16 : 13, dot: 2, least: 1, sweep: false }));
  $('top-search').replaceChildren(placePicker(null, (p) => go(`/?p=${p.id}`), t('search'), (q) => go(`/search?${query({ q })}`)));
}

async function route() {
  const mine = ++turn;
  const [name, load] = VIEWS[location.pathname] ?? ['missing', () => missing];
  const page = await load();
  if (mine !== turn) return;
  for (const v of NAMES) $(`view-${v}`).hidden = v !== name;
  document.body.dataset.view = name;
  for (const a of document.querySelectorAll('[data-nav]')) a.dataset.nav === name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (current && current !== name && !calm.matches) $(`view-${name}`).animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' });
  current = name;
  $('foot-contact').replaceChildren(contactLine() || '');
  await page.render(new URLSearchParams(location.search), go, getLang());
}

export function go(url) {
  if (url !== location.pathname + location.search) history.pushState({}, '', url);
  scrollTo({ top: 0, behavior: calm.matches || current !== 'map' ? 'instant' : 'smooth' });
  $('panel').focus({ preventScroll: true });
  return route();
}
export function speak(next) {
  if (next !== getLang()) setLang(next);
  texts();
  return route();
}

document.addEventListener('click', (e) => {
  if (e.target.closest?.('[data-tour]')) return startTour(go);
  const a = e.target.closest?.('a[data-link]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  go(a.getAttribute('href'));
});
addEventListener('popstate', route);
$('lang').addEventListener('click', () => speak(getLang() === 'bn' ? 'en' : 'bn'));

async function begin() {
  try {
    texts();
    const [data, all] = await Promise.all([get('/labels.json'), get('/api/place?id=bd')]);
    setLabels({ ...data, byGroup: Object.fromEntries(Object.entries(all.counts).map(([g, types]) => [g, Object.keys(types)])) });
    document.querySelector('main').append(h('footer.foot', h('p.public', { 'data-t': 'publicShort' }, t('publicShort')), h('div', { id: 'foot-contact' }), h('button.quiet', { type: 'button', 'data-tour': true, 'data-t': 'howItWorks' }, t('howItWorks')), h('a', { href: '/about', 'data-link': true, 'data-t': 'about' }, t('about'))));
    await route();
    welcome(go, speak);
  } catch (error) {
    console.error(error);
    $('view-map').hidden = false;
    $('panel').replaceChildren(problem(() => location.reload()));
  }
}
console.assert(Object.keys(TEXT.en).every((k) => k in TEXT.bn) && Object.keys(TEXT.bn).every((k) => k in TEXT.en), 'a text is missing in one language');
begin();

// First visit: ask whether the person is new, then show the real page step by step. Can be opened again from every page.
import { $, calm, h, icon, phone } from './dom.js';
import { getLang, nameOf, num, t } from './i18n.js';

const EXAMPLE = { id: 'u138', en: 'Puthia', bn: 'পুঠিয়া' };
const tab = (name) => document.querySelector(`[data-tab=${name}]`)?.click();
const STEPS = [  // [text, where, what to point at]
  { text: 't1', url: '/', at: () => $(phone.matches ? 'map' : 'stage') },
  { text: 't2', url: `/?p=${EXAMPLE.id}`, at: () => (tab('numbers'), $('needs')) },
  { text: 't3', url: `/?p=${EXAMPLE.id}`, at: () => (tab('directory'), document.querySelector('#panel .tiles')) },
  { text: 't4', url: `/?p=${EXAMPLE.id}`, at: () => $('trail') },
  { text: 't5', url: `/?p=${EXAMPLE.id}`, at: () => (phone.matches ? document.querySelector('[data-nav=search]') : document.querySelector('#top-search .box')) },
  { text: 't6', url: `/?p=${EXAMPLE.id}`, at: () => document.querySelector('[data-nav=download]') },
];
const seen = () => localStorage.setItem('welcomed', '1');

/** On the first visit only. A shared link opens straight away with one line at the bottom; the front page asks in the middle. */
export function welcome(go, speak) {
  if (localStorage.getItem('welcomed')) return;
  const inFront = location.pathname === '/' && !location.search;
  const box = h(`dialog.welcome${inFront ? '' : '.aside'}`, { 'aria-labelledby': 'welcome-title' });
  const leave = (then) => { seen(); box.close(); box.remove(); then?.(); };
  const show = h('button.solid', { type: 'button', onclick: () => leave(() => startTour(go)) });
  const fill = () => (inFront ? box.replaceChildren(
    h('div.languages', { role: 'group', 'aria-label': 'ভাষা / Language' }, [['bn', 'বাংলা'], ['en', 'English']].map(([l, name]) => h('button', { type: 'button', lang: l, 'aria-pressed': String(l === getLang()), onclick: async () => { await speak(l); fill(); } }, name))),
    h('h2', { id: 'welcome-title', tabindex: -1, autofocus: true }, t('welcome')), h('p', t('welcomeText')), h('p.ask', t('askNew')),
    h('div.choices', (show.replaceChildren(t('yesShow')), show), h('button.quiet', { type: 'button', onclick: () => leave() }, t('noThanks'))))
    : box.replaceChildren(h('p', { id: 'welcome-title' }, t('askNew')), (show.replaceChildren(t('howItWorks')), show), h('button.clear', { type: 'button', 'aria-label': t('close'), onclick: () => leave() }, icon('close'))));
  fill();
  box.addEventListener('cancel', () => leave());
  document.body.append(box);
  inFront ? box.showModal() : box.setAttribute('open', '');  // show() would take the focus away from the page
}

export async function startTour(go) {
  if (document.querySelector('.tour')) return;
  seen();
  const before = location.pathname + location.search, hole = h('div.hole'), card = h('div.card', { role: 'document' }), box = h('dialog.tour', { 'aria-label': t('howItWorks') }, hole, card);
  let at = 0, target = null;

  const put = () => {
    if (!target?.isConnected) return;
    const r = target.getBoundingClientRect(), gap = phone.matches ? 4 : 8, top = Math.max(r.top - gap, 4), bottom = Math.min(r.bottom + gap, innerHeight - 4), left = Math.max(r.left - gap, 4), right = Math.min(r.right + gap, innerWidth - 4);
    Object.assign(hole.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
    const w = card.offsetWidth, tall = card.offsetHeight, within = (v, max) => Math.max(12, Math.min(v, max - 12));
    // beside the target if there is room, else below, above, or over its lower end
    const [x, y] = innerWidth - right > w + 24 ? [right + 16, within(top, innerHeight - tall)] : left > w + 24 ? [left - w - 16, within(top, innerHeight - tall)]
      : innerHeight - bottom > tall + 24 ? [within(left, innerWidth - w), bottom + 14] : top > tall + 24 ? [within(left, innerWidth - w), top - tall - 14] : [within(left, innerWidth - w), innerHeight - tall - 12];
    card.style.transform = `translate(${x}px, ${y}px)`;
  };
  const end = (to) => {
    removeEventListener('resize', put);
    removeEventListener('scroll', put, true);
    box.close();
    box.remove();
    if (to && to !== location.pathname + location.search) go(to);
  };
  async function show(i) {
    at = i;
    const step = STEPS[i], last = i === STEPS.length - 1;
    box.setAttribute('aria-busy', 'true');
    if (location.pathname + location.search !== step.url) await go(step.url);
    if (at !== i || !box.isConnected) return;
    target = step.at();
    if (!target) return end(before);
    card.replaceChildren(h('p.step', h('span.sr', t('step', { i: num(i + 1), n: num(STEPS.length) })), STEPS.map((_, n) => h(`i${n <= i ? '.lit' : ''}`))), h('h2', { tabindex: -1 }, t(step.text)), h('p', t(i === 0 && phone.matches ? 't1p' : `${step.text}b`, { place: nameOf(EXAMPLE) })),
      h('div.choices', h('button.solid', { type: 'button', onclick: () => (last ? end('/') : show(i + 1)) }, t(last ? 'finish' : 'next')), i > 0 && h('button.quiet', { type: 'button', onclick: () => show(i - 1) }, t('previous')), !last && h('button.quiet.skip-tour', { type: 'button', onclick: () => end(before) }, t('skipTour'))));
    const r = target.getBoundingClientRect(), room = phone.matches ? 70 : 90;
    if (r.top < room || r.bottom > innerHeight - room) target.scrollIntoView({ behavior: 'instant', block: r.height > innerHeight * 0.6 ? 'start' : 'center' });
    put();
    box.removeAttribute('aria-busy');
    card.querySelector('h2').focus({ preventScroll: true });
    if (!calm.matches) card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
  }
  box.addEventListener('cancel', (e) => { e.preventDefault(); end(before); });
  addEventListener('resize', put);
  addEventListener('scroll', put, true);
  document.body.append(box);
  box.showModal();
  await show(0);
}

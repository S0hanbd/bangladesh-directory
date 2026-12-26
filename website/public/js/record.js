// One office, officer or service: a row that opens in place to show everything recorded about it.
import { calm, copy, h, icon } from './dom.js';
import { digits, getLang, nameOf, otherName, t } from './i18n.js';

export let labels = { groups: {}, types: {}, kinds: {} };
/** Subjects in the order people look for them; the same on every page. */
export const ORDER = ['officers', 'offices', 'emergency', 'health', 'education', 'leaders', 'utility', 'bank', 'ngo', 'transport', 'culture', 'shops', 'nature'];
export const setLabels = (data) => { labels = data; };
export const word = (pair) => (pair ? pair[getLang() === 'bn' ? 1 : 0] : '');
export const kindOf = (p) => (p.kind === 'ward' || p.level === 0 ? '' : word(labels.kinds[p.kind]));
const isBangla = (s) => /[\u0980-\u09ff]/.test(s);
const text = (tag, s) => h(tag, isBangla(s) ? { lang: 'bn' } : { lang: 'en' }, s);  // sources mix both scripts

/** "02-333, 01711-111" -> [{shown, dial}]. Only numbers a phone can dial as written become links. */
export function phones(value) {
  let main = false;
  return value.split(/\s*,\s*/).map((part) => part.replace(/^-\s*/, '')).filter(Boolean).map((shown) => {
    const plain = shown.replace(/-\d{1,2}$/, '').replace(/[^\d+]/g, '');  // "622301-4" is a range of lines
    if (main && /^\d{2,5}$/.test(plain)) return { shown: t('extension', { n: digits(shown) }) };
    main = true;
    const dial = /^880\d{7,}$/.test(plain) ? `+${plain}` : /^(\+880\d{7,}|0\d{8,}|999|333|1\d{2}|10\d{2}|16\d{3})$/.test(plain) ? plain : '';
    return { shown: digits(shown), dial };
  });
}
export const sign = (picture) => h('span.sign', { 'data-picture': picture }, icon(picture));
const link = (href, label, more = {}) => h('a', { href, ...more }, label);
const outside = (url, label) => (/^https?:\/\//i.test(url) ? link(url, label, { target: '_blank', rel: 'noopener noreferrer nofollow' }) : label);
export const site = (url) => (/^https?:\/\//i.test(url) ? url : `http://${url}`);
const short = (url) => { const s = url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''); return s.length > 46 ? `${s.slice(0, 45)}…` : s; };

export function placeLine(at, below = 0) {
  return at.filter((p) => p.level > below).map(nameOf).filter((name, i, all) => name !== all[i - 1]).join(', ');  // Savar union, Savar upazila: once
}

function details(r, actions) {
  const name = getLang() === 'bn' ? r.bn || r.name : r.name, other = name === r.name ? r.bn : r.name;
  const line = (label, value) => (value && (!Array.isArray(value) || value.length) ? [h('dt', label), h('dd', value)] : []);
  const title = getLang() === 'en' && r.title_en ? r.title_en : r.title;
  return h('div.detail',
    h('dl',
      line(t('nameFrom'), other && text('span', other)),
      line(t('role'), title && [text('span', title), title !== r.title && h('small', { lang: 'bn' }, r.title)]),
      line(t('office'), r.office && text('span', r.office)),
      line(t('phone'), r.phone && phones(r.phone).map((p) => (p.dial ? link(`tel:${p.dial}`, p.shown, { class: 'contact' }) : h('span.contact', p.shown)))),
      line(t('email'), r.email && r.email.split(/[\s,;]+/).filter((m) => m.includes('@')).map((m) => link(`mailto:${m}`, m, { class: 'contact' }))),
      line(t('website'), r.web && outside(site(r.web), short(r.web))),
      line(t('address'), r.address && text('span', r.address)),
      line(t('where'), r.at.length > 0 && h('span', r.at.map((p, i) => [i ? ', ' : '', link(`/?p=${p.id}`, p.level === 1 ? t('divisionOf', { place: nameOf(p) }) : nameOf(p), { 'data-link': true })]))),
      line(t('basis'), r.at.length > 0 && r.basis && t(`basis_${r.basis}`)),
      line(t('source'), r.source && outside(r.source, short(r.source)))),
    h('div.acts',
      r.x !== null && h('button.quiet', { type: 'button', onclick: () => actions.onPin(r) }, icon('pin'), t('showOnMap')),
      r.phone && h('button.quiet', { type: 'button', onclick: (e) => copy(e.currentTarget, phones(r.phone).map((p) => p.dial || p.shown).join(', '), t('copied')) }, icon('copy'), t('copyNumber')),
      h('button.quiet', { type: 'button', onclick: (e) => share(e.currentTarget, r, name) }, icon('share'), t('share'))));
}
function share(button, r, title) {
  const url = `${location.origin}/?p=${r.at[0]?.id ?? 'bd'}&g=${r.grp}&r=${r.id}`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ title, url }).catch(() => {});  // closing the sheet is not an error
  else copy(button, url, t('linkCopied'));
}

/** actions: { level: hide place names down to this level, onPin(record), sign: a picture before the name, name: replaces the name, need: say when no number exists } */
export function recordRow(r, actions, open = false) {
  const name = actions.name || (getLang() === 'bn' ? r.bn || r.name : r.name);
  const title = getLang() === 'en' && r.title_en ? r.title_en : r.title, kind = word(labels.types[r.type]);
  const number = phones(r.phone).find((p) => p.dial);
  const body = h('div.fold', { hidden: !open });
  const toggle = h('button.line', { type: 'button', 'aria-expanded': String(open) }, typeof actions.sign === 'function' ? actions.sign(r) : actions.sign,
    h('span.who', text('strong', name), title ? text('span', title) : r.type !== 'helpline' && h('span', kind), placeLine(r.at, actions.level ?? 0) && h('span.at', placeLine(r.at, actions.level ?? 0))),
    icon('chevron'));
  const row = h(`li.record${open ? '.is-open' : ''}`, { 'data-id': r.id }, h('div.bar', toggle,
    number && h('a.call', { href: `tel:${number.dial}`, 'aria-label': `${t('call', { n: number.shown })}: ${name}` }, icon('call'), h('span', number.shown)),
    !r.phone && actions.need && h('span.none', t('noNumber'))), body);
  if (open) body.append(details(r, actions));
  toggle.addEventListener('click', () => {
    const opening = body.hidden;
    toggle.setAttribute('aria-expanded', String(opening));
    row.classList.toggle('is-open', opening);
    if (opening) {
      if (!body.firstChild) body.append(details(r, actions));
      body.hidden = false;
    }
    if (calm.matches) return void (body.hidden = !opening);
    const full = body.scrollHeight;
    body.getAnimations().forEach((a) => a.cancel());
    const move = body.animate([{ height: opening ? '0px' : `${full}px`, opacity: opening ? 0 : 1 }, { height: opening ? `${full}px` : '0px', opacity: opening ? 1 : 0 }],
      { duration: 240, easing: 'cubic-bezier(.3,.7,.2,1)' });
    move.onfinish = () => { body.hidden = !opening; };
  });
  return row;
}

/** A list that loads page by page: more(offset) answers {rows, total}. */
export function pagedList(first, more, actions) {
  const list = h('ul.records', first.rows.map((r) => recordRow(r, actions)));
  const button = h('button.more', { type: 'button' }, t('more'));
  let shown = first.rows.length;
  button.hidden = shown >= first.total;
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      const next = await more(shown);
      const rows = next.rows.map((r) => recordRow(r, actions));
      list.append(...rows);
      rows[0]?.querySelector('button').focus({ preventScroll: true });
      shown += rows.length;
      button.textContent = t('more');
      button.hidden = shown >= first.total || !rows.length;
    } catch { button.textContent = `${t('failed')} ${t('retry')}`; }
    button.disabled = false;
  });
  return [list, button];
}

export const problem = (again) => h('div.empty', h('p', t('failed')), h('button.solid', { type: 'button', onclick: again }, t('retry')));
export { otherName };

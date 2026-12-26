// The map page: a place on the left, everything recorded for it on the right.
// The right side has up to three tabs: the areas inside the place, the contacts people need most, and everything by subject.
// Large places open on their areas; from the upazila on, the contacts come first.
import * as map from './map.js';
import { contactLine } from './contact.js';
import { dotted } from './dots.js';
import { $, get, h, icon, later, phone, query } from './dom.js';
import { getLang, HELPLINE, nameOf, num, otherName, t } from './i18n.js';
import { placePicker } from './picker.js';
import { kindOf, labels, ORDER, pagedList, problem, recordRow, sign, site, word } from './record.js';

let started, shown = null, wanted = { grp: '', type: '' }, turn = 0;
const SIGN = { police: 'emergency', fire: 'fire', hospital: 'health', health: 'health', clinic: 'health', power: 'utility', head: 'officers', land: 'land' };

function trail(p) {
  const label = (x) => (x.level === 1 ? t('divisionOf', { place: nameOf(x) }) : nameOf(x));  // Dhaka division holds Dhaka district
  $('trail').hidden = !p.level;
  $('trail').replaceChildren(...p.trail.map((x, i, all) => (i === all.length - 1
    ? h('span', { 'aria-current': 'page' }, label(x)) : h('a', { href: x.level ? `/?p=${x.id}` : '/', 'data-link': true }, label(x)))));
  $('trail').scrollLeft = 9999;
  $('trail').classList.toggle('cut', $('trail').scrollLeft > 0);
}

function lastPlace() {
  try { return JSON.parse(localStorage.getItem('last')); } catch { return null; }
}

function home() {
  const last = lastPlace();
  return [h('header.head.home', h('h1', t('homeTitle')),
    placePicker(null, goPlace, t('typePlace'), (q) => shown.go(`/search?${query({ q })}`)),
    last?.id && h('a.last', { href: `/?p=${last.id}`, 'data-link': true }, t('backTo', { place: nameOf(last) }), icon('next')))];
}

function heading(p) {
  const town = p.trail.some((x) => ['city', 'ward', 'town'].includes(x.kind));  // the census calls the villages of a town mahallas
  const kind = p.level === 5 && town ? t('mahalla') : kindOf(p);
  const census = p.pop > 0 && [`${num(p.pop)} ${t('people')}`, `${num(p.hh)} ${t('households')}`, p.level < 5 && `${num(p.villages)} ${t(town ? 'mahallas' : p.kind === 'union' ? 'villages' : 'villagesMahallas')}`].filter(Boolean).join(', ');
  const up = p.trail.at(-2);
  return h('header.head',
    up && h('a.up', { href: up.level ? `/?p=${up.id}` : '/', 'data-link': true }, icon('back'), t('upTo', { place: up.level === 1 ? t('divisionOf', { place: nameOf(up) }) : nameOf(up) })),
    h('h1', dotted(nameOf(p))), h('p.sub', [otherName(p), kind].filter(Boolean).join(', '),
      p.url && h('a.official', { href: site(p.url), target: '_blank', rel: 'noopener noreferrer' }, t('officialSite'))),
    census && h('p.census', `${census} (${t('census')})`),
    p.bn_src && ['ai', 'words'].includes(p.bn_src) && getLang() === 'bn' && h('p.census', t('bnMachine')));
}

function village(p) {
  const percent = (v) => (v === '' || v === null ? '' : `${num(Number(v))}%`);
  const rows = [[t('female'), p.female && p.pop > 0 && percent(Math.round(100 * p.female / p.pop))], [t('literacy'), percent(p.lit)], [t('electricity'), percent(p.power)],
    [t('internet'), percent(p.net)], [t('mauza'), p.mauza]].filter(([, v]) => v);
  return rows.length > 0 && h('section', h('dl.facts', rows.map(([k, v]) => h('div', h('dt', k), h('dd', v)))));
}

/** The next smaller places, for those who prefer a list to the map and for places without an outline. */
function children(p) {
  const level = p.level ? Math.min(...p.children.map((c) => c.level)) : 1, order = new Intl.Collator(getLang() === 'bn' ? 'bn' : 'en', { numeric: true });
  const list = p.children.filter((c) => c.level === level).sort((a, b) => order.compare(nameOf(a), nameOf(b)));
  if (!list.length) return null;
  const title = ['', 'pickDivision', 'pickDistrict', 'pickUpazila', list.every((c) => c.kind === 'ward') ? 'pickWard' : 'pickArea', ['ward', 'town'].includes(p.kind) ? 'mahallasIn' : 'villagesIn'][level];
  const first = level < 4 ? 30 : phone.matches ? 8 : 15;
  const twice = (c) => level < 5 && list.some((o) => o !== c && nameOf(o) === nameOf(c));  // a union and a town often share a name
  const row = (c) => h('li', h('a', { href: `/?p=${c.id}`, 'data-link': true }, nameOf(c), twice(c) ? h('small', kindOf(c)) : level === 5 && c.pop > 0 && h('small', num(c.pop))));
  const ul = h('ul.chips', list.slice(0, first).map(row));
  const more = list.length > first && h('button.quiet', { type: 'button', 'aria-expanded': 'false', onclick: () => {
    const all = more.getAttribute('aria-expanded') === 'false';
    ul.replaceChildren(...(all ? list : list.slice(0, first)).map(row));
    more.setAttribute('aria-expanded', String(all));
    more.textContent = all ? t('showLess') : t('showAll', { n: num(list.length) });
  } }, t('showAll', { n: num(list.length) }));
  const find = list.length > first && h('input', { type: 'search', placeholder: t('narrowList'), 'aria-label': t('narrowList'), oninput: () => {
    const q = find.value.trim().toLowerCase(), hits = q && list.filter((c) => `${c.en} ${c.bn}`.toLowerCase().includes(q));
    more.hidden = Boolean(q);
    if (q) ul.replaceChildren(...(hits.length ? hits.map(row) : [h('li.empty', t('nothingFound'))]));
    else ul.replaceChildren(...(more.getAttribute('aria-expanded') === 'true' ? list : list.slice(0, first)).map(row));
  } });
  return h('section.below', h('h2', t(title)), find && h('div.box.narrow', icon('search'), find), ul, more);
}

/** Police, hospital, fire service, the officer in charge: what most people come for. */
function needs(p) {
  if (!p.needs.length) return null;
  const rows = p.needs.map((x) => {
    const mark = SIGN[x.need] && sign(SIGN[x.need]);
    if (x.n) {
      return h('li.record', h('a.line', { href: `/?${query({ p: x.in.id, g: x.grp, t: x.type })}`, 'data-link': true, onclick: (e) => { if (x.in.id === p.id && openSubject) e.preventDefault(), openSubject(x.grp, x.type); } },
        mark, h('span.who', h('strong', t(`need_${x.need}`, { n: num(x.n) })), x.in.id !== p.id && h('span', nameOf(x.in))), icon('next')));
    }
    return recordRow(x.record, { level: x.in && x.in.id !== p.id ? x.in.level - 1 : p.level, onPin: showOnMap, sign: mark, need: true, name: x.need === 'helpline' && getLang() === 'en' && HELPLINE[x.record.phone] });
  });
  const first = p.level ? rows.length : 6, list = h('ul.records', rows.slice(0, first));
  const more = rows.length > first && h('button.quiet', { type: 'button', onclick: () => { list.append(...rows.slice(first)); more.remove(); rows[first].querySelector('button').focus({ preventScroll: true }); } }, t('showAll', { n: num(rows.length) }));
  return h('section.needs', { id: 'needs' }, h('h2', t(p.level ? 'needs' : 'helplines')), list, more, h('p.when', t('collected')));
}

const goPlace = (p) => shown.go(`/?p=${p.id}`);
let openSubject = null;
/** One part of the panel at a time. The open tab is kept in the history entry, so the back button returns to it. */
const PICTURE = { places: 'pin', numbers: 'call', directory: 'every' }, TITLE = { places: 'tabPlaces', numbers: 'tabNumbers', directory: 'tabDirectory' };
let openTab = '', showTab = () => {};
function tabs(parts, first) {
  const names = Object.keys(parts).filter((k) => parts[k]);
  const pages = names.map((k) => h('div.part', { id: `part-${k}`, role: 'tabpanel', 'aria-labelledby': `tab-${k}` }, parts[k]));
  const buttons = names.map((k, i) => h('button', { type: 'button', role: 'tab', id: `tab-${k}`, 'data-tab': k, 'aria-controls': `part-${k}`,
    onclick: () => (k === 'directory' && openTab === k ? $('directory').dispatchEvent(new Event('subjects')) : showTab(k)),  // pressed again: back to all subjects
    onkeydown: (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (step) e.preventDefault(), showTab(names[(i + step + names.length) % names.length]), bar.querySelector('[aria-selected=true]').focus();
    } }, icon(PICTURE[k]), h('span', t(TITLE[k]))));
  const bar = h('div.tabs', { role: 'tablist', 'aria-label': t('tabs') }, buttons), top = h('div.tabs-top');
  showTab = (k) => {
    openTab = names.includes(k) ? k : names[0];
    buttons.forEach((b, i) => { const on = names[i] === openTab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; pages[i].hidden = !on; });
    history.replaceState({ ...history.state, tab: openTab }, '');
    if (bar.isConnected && top.getBoundingClientRect().top < bar.getBoundingClientRect().top - 1) top.scrollIntoView({ behavior: 'instant', block: 'start' });  // a new part starts at its beginning
  };
  showTab(first);
  return [top, bar, h('div.picked'), pages];
}

/** Everything recorded for the place, one subject at a time. */
function directory(p, options) {
  const box = h('section.directory', { id: 'directory' });
  openSubject = null;
  if (Object.keys(p.counts).length) fill(box, p, p, p.counts, options);
  else {  // a village rarely has its own office: say so and show the nearest larger place
    (async () => {
      for (const up of p.trail.slice(0, -1).reverse()) {
        const q = await get(`/api/place?id=${up.id}`);
        if (Object.keys(q.counts).length) return fill(box, p, q, q.counts, options);
      }
    })().catch(() => box.replaceChildren(problem(() => box.replaceWith(directory(p, options)))));
  }
  return box;
}

function fill(box, p, from, counts, options) {
  const total = (g) => (g ? [g] : groups).reduce((sum, one) => sum + Object.values(counts[one]).reduce((a, b) => a + b, 0), 0);
  const groups = ORDER.filter((g) => counts[g]);
  let group = groups.includes(wanted.grp) ? wanted.grp : '', type = group === wanted.grp ? wanted.type : '', text = '', withPhone = false, asked = 0;
  const actions = { level: from.level, onPin: showOnMap };
  const nameSubject = (g) => (g ? word(labels.groups[g]) : t('everything'));
  const tiles = h('div.tiles', { role: 'group', 'aria-label': t('category') }, groups.map((g) => h('button', { type: 'button', 'data-group': g, onclick: () => choose(g) }, sign(g), h('span', nameSubject(g)), h('small', num(total(g))))));
  const title = h('h3', { tabindex: -1 });
  const pickType = h('select', { 'aria-label': t('type'), onchange: () => { type = wanted.type = pickType.value; remember(); load(); } });
  const find = h('input', { type: 'search', placeholder: t('nameOrPost'), 'aria-label': t('findIn', { place: nameOf(from) }), enterkeyhint: 'search', oninput: later(() => { text = find.value; load(); }, 250) });
  const onlyPhone = h('label.check', h('input', { type: 'checkbox', onchange: (e) => { withPhone = e.target.checked; load(); } }), t('withPhone'));
  const out = h('div.list');
  const opened = h('div.opened', { hidden: !group },
    h('button.up', { type: 'button', onclick: () => { choose(''); home.querySelector('h2').focus({ preventScroll: true }); } }, icon('back'), t('otherSubject')), h('div.subject', title),
    h('div.filters', pickType, h('div.box', icon('search'), find), onlyPhone), out);

  function remember() {
    const url = new URL(location);
    group ? url.searchParams.set('g', group) : url.searchParams.delete('g');
    type ? url.searchParams.set('t', type) : url.searchParams.delete('t');
    url.searchParams.delete('r');
    history.replaceState(history.state, '', url);
  }
  function choose(g, only = '') {
    wanted = { grp: g, type: only };
    [group, type, text, withPhone] = [g, only, '', false];
    find.value = '';
    onlyPhone.firstChild.checked = false;
    opened.hidden = !g;
    home.hidden = Boolean(g);
    remember();
    const loaded = load();
    showTab('directory');
    if (!g) return;
    if (phone.matches) loaded.then(() => group === g && document.querySelector('.tabs-top').scrollIntoView({ behavior: 'smooth', block: 'start' }));  // the map fills half a phone; the list has to be there to scroll to it
    title.focus({ preventScroll: true });
  }
  async function load() {
    const mine = ++asked, asking = { place: from.id, grp: group, type, q: text, phone: withPhone && group !== 'offices' && group !== 'nature' && 1 };
    for (const b of tiles.children) b.setAttribute('aria-pressed', String(b.dataset.group === group));
    if (from === p && p.level < 4) countParts(asking, mine);
    if (!group) return map.drawPoints([]);
    title.replaceChildren(word(labels.groups[group]), h('small', nameOf(from)));
    const kinds = Object.entries(counts[group]);
    const several = type.includes(',') && h('option', { value: type, selected: true }, type.split(',').map((k) => word(labels.types[k])).join(', '));
    pickType.replaceChildren(h('option', { value: '' }, `${t('allTypes')} (${num(total(group))})`), several || '', ...kinds.map(([k, n]) => h('option', { value: k, selected: k === type }, `${word(labels.types[k])} (${num(n)})`)));
    pickType.hidden = kinds.length < 2;
    onlyPhone.hidden = group === 'offices' || group === 'nature';
    out.setAttribute('aria-busy', 'true');
    try {
      const first = await get(`/api/records?${query(asking)}`);
      if (mine !== asked) return;
      out.replaceChildren(...(first.total ? pagedList(first, (offset) => get(`/api/records?${query({ ...asking, offset })}`), actions) : [h('p.empty', t('nothingFound'))]));
      if (text || withPhone) $('live').textContent = t('results', { n: num(first.total) });
    } catch { if (mine === asked) out.replaceChildren(problem(load)); }
    out.removeAttribute('aria-busy');
    if (from.level < 2) return map.drawPoints([]);  // thousands of pins on a whole country say nothing
    try {
      const pins = await get(`/api/points?${query(asking)}`);
      if (mine !== asked || shown?.p !== p) return;
      map.drawPoints(pins);
      if (pins.length) title.lastChild.append(h('span.on-map', t('onMap', { n: num(pins.length) })));  // says what the orange dots are
      options.note(pins.length >= 1500 ? t('pinsCut', { n: num(pins.length) }) : '');
    } catch { /* the list is there; the map only lacks its dots */ }
  }
  /** The numbers and shades on the map: the same choice as the list, counted for each part of the place. */
  async function countParts(asking, mine) {
    try {
      const parts = await get(`/api/spread?${query(asking)}`), names = asking.grp ? labels.types : labels.groups;
      if (mine !== asked || shown?.p !== p) return;
      map.drawNumbers(p.id, Object.fromEntries(Object.entries(parts).map(([id, [n, top]]) => [id, { n, top: top.map(([k, m]) => [word(names[k]), m]) }])), asking.grp ? nameSubject(group) : t('entries'));
    } catch { /* the map only lacks its numbers */ }
  }
  if (from === p) openSubject = choose;
  box.addEventListener('subjects', () => choose(''));
  const home = h('div.subjects', { hidden: Boolean(group) }, h('h2', { tabindex: -1 }, t('browse')), tiles);
  if (group && shown?.p === p && !new URL(location).searchParams.has('g')) remember();  // the subject came along from the last place
  box.replaceChildren(from !== p ? h('p.from', t('fromParent', { place: nameOf(p), parent: nameOf(from) })) : '', home, opened);
  load();
}

async function showOnMap(r) {
  map.focusOn(r.x, r.y);
  map.pickPin(r.id);
  if (phone.matches) $('map').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** A pin was clicked (or a link names a record): open it above the list. */
async function openRecord(id) {
  const holder = $('panel').querySelector('.picked');
  if (!holder) return;
  let r;
  try { r = await get(`/api/record?id=${id}`); } catch { return; }
  const url = new URL(location);
  url.searchParams.set('r', id);
  history.replaceState(history.state, '', url);
  const close = h('button.clear', { type: 'button', 'aria-label': t('close'), onclick: () => {
    holder.replaceChildren();
    map.pickPin(null);
    url.searchParams.delete('r');
    history.replaceState(history.state, '', url);
  } }, icon('close'));
  holder.replaceChildren(h('ul.records', recordRow(r, { level: 0, onPin: showOnMap, sign: sign(r.grp) }, true)), close);
  map.pickPin(id);
  holder.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  return r;
}

export async function render(params, go) {
  const mine = ++turn, id = params.get('p') || 'bd', panel = $('panel');
  // an entry of the history knows its tab; a new place keeps the subject that is open, and the front page starts afresh
  const known = history.state?.tab, tab = params.get('g') ? 'directory' : known ?? (id !== 'bd' && openTab === 'directory' ? openTab : '');
  if (params.get('g')) wanted = { grp: params.get('g'), type: params.get('t') || '' };
  else wanted = { grp: known || tab !== 'directory' ? '' : wanted.grp, type: '' };
  panel.setAttribute('aria-busy', 'true');
  try {
    started ??= map.start((to) => shown.go(`/?p=${to}`), openRecord);
    await started;
    const p = await get(`/api/place?id=${encodeURIComponent(id)}`);
    if (mine !== turn) return;
    const fresh = shown?.p.id !== p.id;
    shown = { p, go };
    if (p.level > 2) localStorage.setItem('last', JSON.stringify({ id: p.id, en: p.en, bn: p.bn }));
    document.title = p.level ? `${nameOf(p)} | ${t('brand')}` : `${t('brand')}: ${t('homeTitle')}`;
    trail(p);
    $('credit').textContent = t('credit');
    let first = '', second = '';
    const note = () => { $('map-note').textContent = first || second; $('map-note').hidden = !(first || second); };
    note();
    const facts = p.level === 5 && village(p), need = needs(p), parts = { places: children(p), numbers: (need || facts) && [need, facts], directory: directory(p, { note: (s) => { second = s; note(); } }) };
    panel.replaceChildren(h('div.inner', p.level ? heading(p) : home(), tabs(parts, tab || (p.level > 2 ? 'numbers' : 'places')),
      h('footer.ends', h('p.public', t('publicShort')), contactLine(), h('button.quiet', { type: 'button', 'data-tour': true }, t('howItWorks')), h('a', { href: '/about', 'data-link': true }, t('about')))));
    if (fresh) panel.scrollTop = 0;
    const why = await map.show(p);
    if (mine !== turn) return;
    if (why) {
      const drawnParent = [...p.trail].reverse().find((x) => x.level === (why === 'noPoint' ? 4 : 3)) ?? p.trail.at(-2);
      first = why === 'greyAreas' ? t(why) : t(why, { place: nameOf(why === 'noShape' ? p.trail.find((x) => x.level === 4) : p), parent: nameOf(drawnParent) });
      note();
    }
    if (params.get('r')) {
      const r = await openRecord(Number(params.get('r')));
      if (r && r.x !== null) map.focusOn(r.x, r.y), map.pickPin(r.id);
    }
  } catch (error) {
    if (mine !== turn) return;
    if (!shown) started = undefined;
    panel.replaceChildren(h('div.inner', error?.message === 'Unknown place' ? h('div.empty', h('p', t('notFound')), h('p', t('notFoundWhy')), h('a.solid', { href: '/', 'data-link': true }, t('toMap'))) : problem(() => render(params, go))));
  } finally {
    if (mine === turn) panel.removeAttribute('aria-busy');
  }
}

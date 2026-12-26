import { $, get, h, icon, later, query } from './dom.js';
import { nameOf, num, t } from './i18n.js';
import { placePicker } from './picker.js';
import { kindOf, labels, ORDER, pagedList, placeLine, problem, sign, word } from './record.js';

// what people ask for most: [text, picture, search]
const OFTEN = [['n_police', 'emergency', { grp: 'emergency', type: 'thana' }], ['n_hospital', 'health', { grp: 'health', type: 'upazila_health_complex' }], ['n_fire', 'fire', { grp: 'emergency', type: 'fire_station' }],
  ['n_power', 'utility', { grp: 'utility', type: 'electricity_office' }], ['n_uno', 'officers', { q: 'UNO' }], ['n_dc', 'officers', { q: 'জেলা প্রশাসক' }], ['n_passport', 'passport', { q: 'পাসপোর্ট' }], ['n_post', 'mail', { grp: 'utility', type: 'post_office' }]];

function placeCards(places) {
  const cards = places.map((p) => h('li', h('a', { href: `/?p=${p.id}`, 'data-link': true },
    sign('pin'), h('div', h('strong', nameOf(p)), h('span', [kindOf(p), placeLine(p.trail)].filter(Boolean).join(', '))))));
  const list = h('ul', cards.slice(0, 4));  // the records follow below: leave them in sight
  const more = cards.length > 4 && h('button.quiet', { type: 'button', onclick: () => { list.append(...cards.slice(4)); more.remove(); cards[4].firstChild.focus({ preventScroll: true }); } }, t('showAll', { n: num(cards.length) }));
  return h('section.found-places', h('h2', t('places')), list, more);
}

export async function render(params, go, lang) {
  const root = $('view-search');
  root.replaceChildren();  // an earlier list must not take a click that is about to be lost
  const state = { q: params.get('q') || '', place: params.get('place') || '', grp: params.get('grp') || '', type: params.get('type') || '', phone: params.get('phone') || '' };
  document.title = `${state.q || t('search')} | ${t('brand')}`;
  const place = state.place ? await get(`/api/place?id=${encodeURIComponent(state.place)}`).catch(() => null) : null;
  if (!place) state.place = '';
  let asked = 0;
  const box = h('input', { type: 'search', id: 'q', value: state.q, placeholder: t('searchHint'), autocomplete: 'off', enterkeyhint: 'search', maxlength: 120 });
  const out = h('div.results');
  const kinds = h('select', { id: 'search-type', onchange: () => { state.type = kinds.value; run(); } });
  const groups = h('div.pills', { role: 'group', 'aria-label': t('category') });
  const typeField = h('div.field', h('label', { for: 'search-type' }, t('type')), kinds);
  let phoneOnly;
  const filters = h('div.search-filters',
    placePicker(place, (p) => { state.place = p?.id ?? ''; run(); }, t('inPlace')), typeField,
    phoneOnly = h('label.check', h('input', { type: 'checkbox', checked: state.phone === '1', onchange: (e) => { state.phone = e.target.checked ? '1' : ''; run(); } }), t('withPhone')));

  async function run() {
    const mine = ++asked;
    const url = `/search${query(state) && `?${query(state)}`}`;
    if (url !== location.pathname + location.search) history.replaceState(history.state, '', url);
    kinds.replaceChildren(h('option', { value: '' }, t('allTypes')), ...Object.entries(labels.types)
      .filter(([k]) => !state.grp || labels.byGroup[state.grp]?.includes(k)).sort((a, b) => word(a[1]).localeCompare(word(b[1])))
      .map(([k, v]) => h('option', { value: k, selected: k === state.type }, word(v))));
    const start = !state.q.trim() && !state.grp && !state.type;
    root.classList.toggle('asked', !start);
    typeField.hidden = phoneOnly.hidden = start && !state.place;  // nothing to narrow yet
    if (start && !state.place) {
      groups.replaceChildren();
      const all = await get('/api/place?id=bd').catch(() => null);
      if (mine !== asked) return;
      const n = all && Object.values(all.counts).flatMap(Object.values).reduce((a, b) => a + b, 0);
      return out.replaceChildren(h('section.start', h('h2', t('whatNeed')), h('div.tiles', OFTEN.map(([text, picture, wanted]) => h('button', { type: 'button', onclick: () => { Object.assign(state, wanted); box.value = state.q; run(); } },
        sign(picture), h('span', t(text))))), n && h('p.when', t('startSearch', { n: num(n) }))));
    }
    out.setAttribute('aria-busy', 'true');
    try {
      const [found, wide] = await Promise.all([get(`/api/search?${query(state)}`), get(`/api/search?${query({ ...state, grp: '', type: '' })}`)]);
      if (mine !== asked) return;
      const all = Object.values(wide.groups).reduce((a, b) => a + b, 0);
      const tab = (g, label, n) => h('button', { type: 'button', 'aria-pressed': String(state.grp === g), onclick: () => { state.grp = g; state.type = ''; run(); } }, label, h('small', num(n)));
      groups.replaceChildren(...(all ? [tab('', t('all'), all), ...ORDER.filter((g) => wide.groups[g] || g === state.grp).map((g) => tab(g, word(labels.groups[g]), wide.groups[g] ?? 0))] : []));
      const actions = { sign: (r) => sign(r.type === 'fire_station' ? 'fire' : r.grp), onPin: (r) => go(`/?p=${r.at[0].id}&g=${r.grp}&r=${r.id}`) };
      out.replaceChildren(...[
        found.places.length > 0 && !state.grp && !state.type && placeCards(found.places),
        found.suggestion && h('p.suggest', h('button.quiet', { type: 'button', onclick: () => { box.value = state.q = found.suggestion; run(); } }, t('didYouMean', { q: found.suggestion }))),
        found.total > 0 && h('div.count', h('h2', t('results', { n: num(found.total) })), h('a.quiet', { href: `/download?${query({ q: state.q, place: state.place, grp: state.grp, type: state.type, phone: state.phone })}`, 'data-link': true }, t('downloadThese'))),
        ...(found.total ? pagedList(found, (offset) => get(`/api/search?${query({ ...state, offset })}`), actions) : []),
        !found.total && !found.places.length && h('p.empty', t('nothingFound')),
      ].filter(Boolean));
      $('live').textContent = t('results', { n: num(found.total) });
    } catch { if (mine === asked) out.replaceChildren(problem(run)); }
    if (mine === asked) out.removeAttribute('aria-busy');
  }
  const typed = later(() => { state.q = box.value; document.title = `${state.q || t('search')} | ${t('brand')}`; run(); }, 220);
  box.addEventListener('input', typed);
  root.replaceChildren(h('div.inner', h('div.ask-box', h('form.big-search', { role: 'search', onsubmit: (e) => { e.preventDefault(); box.blur(); } }, h('label', { for: 'q' }, h('h1', t('searchAsk'))), h('div.box', icon('search'), box)), filters), groups, out));
  if (matchMedia('(hover: hover)').matches) box.focus({ preventScroll: true });
  await run();
}

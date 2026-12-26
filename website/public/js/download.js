import { $, get, h, icon, later, query } from './dom.js';
import { num, t } from './i18n.js';
import { placePicker } from './picker.js';
import { askPromise } from './promise.js';
import { labels, problem, word } from './record.js';

const size = (n) => (n >= 1e6 ? `${num(Math.round(n / 1e5) / 10)} MB` : `${num(Math.max(1, Math.round(n / 1000)))} KB`);
const TABLE_NAMES = {
  contacts_by_location: ['All contacts, with their places', 'সব যোগাযোগের তথ্য, এলাকাসহ'], villages: ['Villages', 'গ্রাম'], divisions: ['Divisions', 'বিভাগ'], districts: ['Districts', 'জেলা'],
  upazilas: ['Upazilas', 'উপজেলা'], unions: ['Unions', 'ইউনিয়ন'], city_corporations: ['City corporations', 'সিটি করপোরেশন'], postcodes: ['Postcodes', 'পোস্টকোড'], officials: ['Government officers', 'সরকারি কর্মকর্তা'],
  representatives: ['Ministers, MPs, administrators', 'মন্ত্রী, সংসদ সদস্য ও প্রশাসক'], government_offices: ['Government offices', 'সরকারি অফিস'], national_bodies: ['Ministries and national bodies', 'মন্ত্রণালয় ও জাতীয় সংস্থা'],
  police_stations: ['Police stations', 'থানা ও পুলিশ ফাঁড়ি'], fire_stations: ['Fire stations', 'ফায়ার স্টেশন'], health_facilities: ['Hospitals and clinics', 'হাসপাতাল ও ক্লিনিক'], education_institutions: ['Schools and colleges', 'স্কুল ও কলেজ'],
  public_services: ['Utilities and post offices', 'বিদ্যুৎ, পানি ও ডাকঘর'], financial_institutions: ['Banks', 'ব্যাংক'], ngos: ['NGOs', 'এনজিও'], transport: ['Transport', 'পরিবহন'], places: ['Worship and heritage', 'উপাসনালয় ও ঐতিহ্য'],
  points_of_interest: ['Shops and amenities', 'দোকান ও সুবিধা'], geographic_features: ['Rivers and nature', 'নদী ও প্রকৃতি'], village_population: ['Population by village', 'গ্রামভিত্তিক জনসংখ্যা'],
  village_education_work: ['Education and work by village', 'গ্রামভিত্তিক শিক্ষা ও কাজ'], village_living: ['Homes and services by village', 'গ্রামভিত্তিক ঘর ও সেবা'], upazila_religion_ethnicity: ['Religion and ethnicity by upazila', 'উপজেলাভিত্তিক ধর্ম ও জাতিসত্তা'],
};
const LEVELS = ['division', 'district', 'upazila', 'union', 'village'];

export async function render(params) {
  const root = $('view-download');
  document.title = `${t('download')} | ${t('brand')}`;
  const s = { set: params.get('set') === 'places' ? 'places' : 'records', level: LEVELS.includes(params.get('level')) ? params.get('level') : 'district', place: params.get('place') || '',
    grp: new Set((params.get('grp') || '').split(',').filter((g) => labels.groups[g])), type: params.get('type') || '', q: params.get('q') || '', phone: params.get('phone') || '', pin: params.get('pin') || '', format: params.get('format') || 'csv' };
  let place = s.place ? await get(`/api/place?id=${encodeURIComponent(s.place)}`).catch(() => null) : null, asked = 0;
  if (!place) s.place = '';
  const wanted = () => (s.set === 'places' ? { set: 'places', level: s.level, place: s.place, pin: s.pin } : { set: 'records', place: s.place, grp: [...s.grp].join(','), type: s.type, q: s.q, phone: s.phone, pin: s.pin });

  const radios = (name, options, value, change) => h('div.segments', { role: 'radiogroup', 'aria-label': t(name) }, options.map(([v, label]) => h('label', h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => change(v) }), h('span', label))));
  let file = '';
  const button = h('button.solid.get', { type: 'button', disabled: true, onclick: () => askPromise(file) }), result = h('div.preview'), types = h('select', { id: 'dl-type', onchange: () => { s.type = types.value; update(); } });
  const check = (key, label) => h('label.check', h('input', { type: 'checkbox', checked: s[key] === '1', onchange: (e) => { s[key] = e.target.checked ? '1' : ''; update(); } }), label);
  const hint = h('p.hint');
  const words = h('input', { id: 'dl-q', type: 'search', value: s.q, maxlength: 120, oninput: later(() => { s.q = words.value; update(); }, 250) });

  const phoneOnly = check('phone', t('withPhone'));
  const onlyRecords = [
    h('fieldset', h('legend', t('category')), h('div.picks', Object.entries(labels.groups).map(([g, v]) => h('label', h('input', { type: 'checkbox', checked: s.grp.has(g), onchange: (e) => { e.target.checked ? s.grp.add(g) : s.grp.delete(g); s.type = ''; update(); } }), h('span', word(v)))))),
    h('div.field', h('label', { for: 'dl-type' }, t('type')), types),
    h('div.field', h('label', { for: 'dl-q' }, t('word')), words),
  ];
  const onlyPlaces = [h('fieldset', h('legend', t('placeLevel')), radios('placeLevel', LEVELS.map((l) => [l, t(`level_${l}`)]), s.level, (v) => { s.level = v; update(); }))];
  const form = h('form.choose', { onsubmit: (e) => e.preventDefault() },
    h('fieldset', h('legend', t('what')), radios('what', [['records', t('contacts')], ['places', t('placeLists')]], s.set, (v) => { s.set = v; update(); })),
    placePicker(place, (p) => { place = p; s.place = p?.id ?? ''; update(); }, t('inPlace')),
    onlyRecords, onlyPlaces, h('div.checks', phoneOnly, check('pin', t('withPin'))),
    h('fieldset', h('legend', t('format')), radios('format', ['csv', 'json', 'geojson', 'xml', 'sql', 'php'].map((f) => [f, f === 'csv' ? t('excel') : f === 'geojson' ? 'GeoJSON' : f.toUpperCase()]), s.format, (v) => { s.format = v; update(); }), hint));

  async function update() {
    const mine = ++asked;
    for (const n of [...onlyRecords, phoneOnly]) n.hidden = s.set !== 'records';
    onlyPlaces.forEach((n) => { n.hidden = s.set !== 'places'; });
    hint.textContent = t(`f_${s.format}`);
    const allowed = s.grp.size ? [...s.grp].flatMap((g) => labels.byGroup[g]) : Object.keys(labels.types);
    types.replaceChildren(h('option', { value: '' }, t('allTypes')), ...allowed.map((k) => [k, word(labels.types[k])]).sort((a, b) => a[1].localeCompare(b[1])).map(([k, v]) => h('option', { value: k, selected: k === s.type }, v)));
    const url = `/download?${query({ ...wanted(), format: s.format })}`;
    if (url !== location.pathname + location.search) history.replaceState(history.state, '', url);
    result.setAttribute('aria-busy', 'true');
    try {
      const data = await get(`/api/preview?${query({ ...wanted(), pin: s.format === 'geojson' ? 1 : s.pin })}`);
      if (mine !== asked) return;
      const none = !data.total, name = s.format === 'csv' ? t('excel') : s.format === 'geojson' ? 'GeoJSON' : s.format.toUpperCase();
      button.replaceChildren(none ? t('nothingToDownload') : t('downloadNow', { f: name }), none ? '' : h('small', `${num(data.total)} ${t('rows')}`));
      file = `/api/export?${query({ ...wanted(), format: s.format })}`;
      button.disabled = none;
      const kept = data.columns.map((c, i) => [c, i]).filter(([, i]) => data.rows.some((r) => r[i] !== ''));
      result.replaceChildren(none ? h('p.empty', t('nothingFound')) : h('div.sheet', { tabindex: 0, role: 'region', 'aria-label': t('preview') }, h('table', h('caption', t('preview')), h('thead', h('tr', kept.map(([c]) => h('th', { scope: 'col' }, c)))),
        h('tbody', data.rows.map((r) => h('tr', kept.map(([, i]) => h('td', String(r[i]).slice(0, 90)))))))));
      $('live').textContent = `${num(data.total)} ${t('rows')}`;
    } catch (error) {
      if (mine !== asked) return;
      button.disabled = true, button.textContent = t('nothingToDownload');
      result.replaceChildren(/no smaller places/.test(error?.message) ? h('p.empty', t('nothingFound')) : problem(update));
    }
    if (mine === asked) result.removeAttribute('aria-busy');
  }

  const whole = h('section.whole', h('h2', t('wholeTables')), h('p', t('wholeIntro')));
  root.replaceChildren(h('div.inner', h('header', h('h1', t('downloadTitle')), h('p.intro', t('downloadIntro')), h('p.public', t('publicText'))), h('div.maker', form, h('div.outcome', button, result)), whole));
  update();
  try {
    const files = await get('/api/files');
    const names = Object.keys(TABLE_NAMES);
    whole.append(...[files.bundles.length && h('div.bundles', h('h3', t('bundles')), h('p', files.bundles.map((b) => h('button.quiet', { type: 'button', onclick: () => askPromise(`/files/${b.name}`) }, icon('download'), `${b.name.replace(/^.*-|\.zip$/g, '').toUpperCase()} `, h('small', `ZIP, ${size(b.size)}`))))),
      h('details.single', h('summary', t('oneByOne', { n: num(files.tables.length) })), h('ul.tables', files.tables.sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name)).map((f) => h('li', h('strong', word(TABLE_NAMES[f.name]) || f.name),
        h('span', Object.entries(f.formats).map(([ext, n]) => h('button', { type: 'button', onclick: () => askPromise(`/files/${f.name}.${ext}`), 'aria-label': `${word(TABLE_NAMES[f.name]) || f.name}, ${ext.toUpperCase()}, ${size(n)}` }, ext.toUpperCase(), h('small', size(n))))))))) ].filter(Boolean));
  } catch { whole.append(problem(() => render(params))); }
}

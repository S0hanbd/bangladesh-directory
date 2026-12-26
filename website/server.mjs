// Thikana: serves public/ and a read-only API over data/thikana.db. Needs Node 24+, no packages.
//   node server.mjs            (PORT and HOST come from the environment; default 127.0.0.1:8080)
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createGzip, gzipSync } from 'node:zlib';
import path from 'node:path';

const HERE = import.meta.dirname;
const PUBLIC = path.join(HERE, 'public');
const REPO = path.join(HERE, '..', 'publish', 'tables');  // written by crawler/publish.py
const BUNDLES = path.join(HERE, 'data', 'bundles');
const db = new DatabaseSync(path.join(HERE, 'data', 'thikana.db'), { readOnly: true });
db.exec('PRAGMA mmap_size=1000000000; PRAGMA cache_size=-64000');

const statements = new Map();
const sql = (text) => {
  if (!statements.has(text)) statements.set(text, db.prepare(text));
  return statements.get(text);
};

const LEVELS = ['country', 'division', 'district', 'upazila', 'area', 'village'];
const places = new Map();
for (const p of sql('SELECT id, level, kind, parent, en, bn, bn_src FROM places').all()) places.set(p.id, p);
const { groups: GROUPS, types: TYPES } = JSON.parse(readFileSync(path.join(PUBLIC, 'labels.json'), 'utf8'));
const SYNONYMS = JSON.parse(readFileSync(path.join(HERE, 'data', 'synonyms.json'), 'utf8'));

class Bad extends Error {}  // the caller's mistake: answered with 400

// ---------------------------------------------------------------- search text
const quote = (t) => `"${t.replaceAll('"', '')}"`;
export const tokens = (text) =>
  (text.normalize('NFC').toLowerCase().replace(/['’]/g, '').match(/[\p{L}\p{N}\p{M}]+/gu) ?? []).slice(0, 8);

function matcher(list) {
  return list.map((t) => {
    const own = t.length > 2 || list.length === 1 ? `${quote(t)}*` : quote(t);
    return `(${[own, ...(SYNONYMS[t] ?? []).map(quote)].join(' OR ')})`;
  }).join(' AND ');
}

let vocabulary;
function distance(a, b, limit) {  // edits between two words, letter swaps counted once
  let before = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(row[j - 1] + 1, last[j] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > limit) return limit + 1;
    [before, last] = [last, row];
  }
  return last[b.length];
}

function suggest(list) {
  if (!vocabulary) {
    db.exec("CREATE VIRTUAL TABLE IF NOT EXISTS temp.vocab USING fts5vocab(main, words, row)");
    vocabulary = db.prepare('SELECT term, doc FROM temp.vocab WHERE doc >= 8 AND length(term) > 2').all();
  }
  let changed = false;
  const fixed = list.map((t) => {
    const common = sql('SELECT count(*) n FROM (SELECT 1 FROM words WHERE words MATCH ? LIMIT 5)').get(matcher([t])).n;
    if (common === 5) return t;
    const limit = t.length > 5 ? 2 : 1;
    let best = null, score = Infinity;
    for (const { term, doc } of vocabulary) {
      if (Math.abs(term.length - t.length) > limit || (common && doc < 100)) continue;  // a rare word that exists is replaced only by a common one
      const d = distance(t, term, limit) + (term[0] === t[0] ? 0 : 0.5) - Math.log10(doc) / 20;
      if (d < score && d <= limit) [best, score] = [term, d];
    }
    if (best) changed = true;
    return best ?? t;
  });
  return changed ? fixed.join(' ') : null;
}

// ---------------------------------------------------------------- filters shared by lists, search and downloads
function filters(params) {
  const where = [], args = [];
  const id = params.get('place') || 'bd';
  const place = places.get(id);
  if (!place) throw new Bad('Unknown place');
  if (place.level) where.push(`r.${LEVELS[place.level]} = ?`), args.push(id);
  for (const [key, known] of [['grp', GROUPS], ['type', TYPES]]) {
    const wanted = (params.get(key) || '').split(',').filter(Boolean);
    if (wanted.some((w) => !Object.hasOwn(known, w))) throw new Bad(`Unknown ${key}`);
    if (wanted.length) where.push(`r.${key} IN (${wanted.map(() => '?').join()})`), args.push(...wanted);
  }
  if (params.get('phone') === '1') where.push("r.phone <> ''");
  if (params.get('pin') === '1') where.push("r.lat <> ''");
  const list = tokens(params.get('q') || '');
  const from = list.length ? 'words CROSS JOIN records r ON r.id = words.rowid' : 'records r';
  if (list.length) where.unshift('words MATCH ?'), args.unshift(matcher(list));
  else if ((params.get('q') || '').trim()) where.push('0');  // only punctuation was typed
  return { place, list, from, where: where.length ? `WHERE ${where.join(' AND ')}` : '', args };
}

const number = (params, key, fallback, max) => Math.min(Math.max(Math.trunc(Number(params.get(key) ?? fallback)) || 0, 0), max);
const FIELDS = `r.id, r.grp, r.type, r.name, r.bn, r.title, r.title_en, r.office, r.phone, r.email, r.web, r.address, r.lat, r.lon, r.x, r.y,
  r.division, r.district, r.upazila, r.area, r.village, r.basis, r.source`;
const brief = (id) => { const p = places.get(id); return { id, level: p.level, kind: p.kind, en: p.en, bn: p.bn, bn_src: p.bn_src ?? undefined }; };
function trail(id) {
  const out = [];
  for (let p = places.get(id); p; p = places.get(p.parent)) out.unshift(brief(p.id));
  return out;
}
const row = ({ division, district, upazila, area, village, ...r }) => ({ ...r, at: [village, area, upazila, district, division].filter(Boolean).map(brief) });

const remembered = new Map();  // counting a broad search reads every match, so answers are kept
function remember(key, make) {
  if (!remembered.has(key)) {
    if (remembered.size > 800) remembered.delete(remembered.keys().next().value);
    remembered.set(key, make());
  }
  return remembered.get(key);
}

// public hospitals before private clinics, police stations before outposts
const FIRST = {
  health: ['medical_college_hospital', 'district_hospital', 'general_hospital', 'specialized_hospital', 'upazila_health_complex', 'union_health_centre', 'community_clinic', 'private_hospital', 'private_clinic'],
  emergency: ['thana', 'fire_station'],
};
function list(params) {
  const f = filters(params), limit = number(params, 'limit', 30, 100), offset = number(params, 'offset', 0, 1e6);
  // in a place: its own offices first, then those further down; in a search: best match first
  const ranked = !f.list.length && FIRST[params.get('grp')]?.map((type, i) => `WHEN '${type}' THEN ${i}`).join(' ');
  const order = ranked ? `CASE r.type ${ranked} ELSE 99 END, r.phone = '', r.depth, r.rank, r.id` : f.list.length ? 'bm25(words, 10, 6, 4, 1), r.depth, r.rank, r.id' : 'r.grp, r.depth, r.rank, r.id';
  const byGroup = remember(`g ${f.where} ${f.args}`, () =>
    sql(`SELECT r.grp, count(*) n FROM ${f.from} ${f.where} GROUP BY r.grp`).all(...f.args));
  return {
    total: byGroup.reduce((a, g) => a + g.n, 0),
    groups: Object.fromEntries(byGroup.map((g) => [g.grp, g.n])),
    rows: sql(`SELECT ${FIELDS} FROM ${f.from} ${f.where} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...f.args, limit, offset).map(row),
  };
}

// ---------------------------------------------------------------- what people need first in a place
const DC = "r.depth = 2 AND (r.title = 'জেলা প্রশাসক' OR r.title GLOB 'জেলা প্রশাসক ও *' OR r.title GLOB 'জেলা প্রশাসক (*') AND r.source NOT LIKE '%.%.gov.bd/%'".normalize('NFC');  // the district's own page: bodies the DC chairs list them too, sometimes a former one
const UNO = "r.depth = 3 AND r.title_en = 'Upazila Nirbahi Officer (UNO)'";
const HOSPITALS = "r.type IN ('medical_college_hospital', 'district_hospital', 'general_hospital')";
const NEEDS = {  // [need, condition, list to open when there are more than two]
  division: [['head', "r.depth = 1 AND r.title_en = 'Divisional Commissioner'"], ['hospital', HOSPITALS, 'health'], ['police', "r.type = 'thana'", 'emergency'], ['fire', "r.type = 'fire_station'", 'emergency']],
  district: [['police', "r.type = 'thana'", 'emergency'], ['hospital', HOSPITALS, 'health'], ['fire', "r.type = 'fire_station'", 'emergency'], ['head', DC],
    ['health', "r.depth = 2 AND r.title GLOB 'সিভিল সার্জন*'".normalize('NFC')], ['power', "r.type = 'electricity_office'", 'utility']],
  upazila: [['police', "r.type = 'thana'", 'emergency'], ['hospital', HOSPITALS.replace('(', "('upazila_health_complex', "), 'health'], ['fire', "r.type = 'fire_station'", 'emergency'], ['head', UNO],
    ['land', "r.depth = 3 AND r.title_en = 'Assistant Commissioner (Land)'"], ['power', "r.type = 'electricity_office'", 'utility']],
  area: [['head', "r.depth = 4 AND r.title_en IN ('Union Parishad Chairman', 'Chairman', 'Administrator')"], ['clinic', "r.type IN ('union_health_centre', 'community_clinic')", 'health']],
};
const KIND = { police: 'thana', fire: 'fire_station', power: 'electricity_office', hospital: 'upazila_health_complex,medical_college_hospital,district_hospital,general_hospital', clinic: 'union_health_centre,community_clinic' };
const HELPLINES = ['999', '333', '109', '102', '1098', '106', '16122', '16699'];  // for everyone first, then the special ones
function needs(id) {
  const place = places.get(id), level = LEVELS[place.level];
  if (level === 'country') return sql(`SELECT ${FIELDS} FROM records r WHERE r.type = 'helpline' ORDER BY r.id`).all()
    .map((r) => ({ need: 'helpline', record: row(r) })).sort((a, b) => (HELPLINES.indexOf(a.record.phone) + 1 || 99) - (HELPLINES.indexOf(b.record.phone) + 1 || 99));
  if (level === 'village') return needs(place.parent);
  const own = NEEDS[level].flatMap(([need, condition, grp]) => {
    const found = sql(`SELECT ${FIELDS} FROM records r WHERE r.${level} = ? AND ${condition} ORDER BY r.phone = '', r.depth, r.rank, r.id LIMIT ${grp ? 3 : 9}`).all(id)
      .filter((r, i, all) => all.findIndex((o) => o.name === r.name) === i || grp);
    if (!grp || found.length < 3) return found.map((r) => ({ need, place: id, record: row(r) }));  // several holders of one post: show them all, never pick one
    const { n } = sql(`SELECT count(*) n FROM records r WHERE r.${level} = ? AND ${condition}`).get(id);
    return [{ need, place: id, n, grp, type: KIND[need] ?? '' }];
  });
  // a union has no police station or hospital of its own: add those of its upazila, named as such
  return level === 'area' ? [...own, ...needs(place.parent).filter((x) => ['police', 'hospital', 'fire'].includes(x.need))] : own;
}

// ---------------------------------------------------------------- API
const DETAIL = 'pop, hh, villages, female, lit, power, net, mauza, url, x, y, lat, lon';
const api = {
  place(params) {
    const id = params.get('id') || 'bd';
    if (!places.has(id)) throw new Bad('Unknown place');
    return remember(`p ${id}`, () => {
      const { level } = places.get(id);
      const children = id === 'bd'
        ? sql("SELECT id, level, kind, en, bn, pop, villages, x, y, parent, bn_src, n FROM places WHERE level IN (1, 2)").all()
        : sql('SELECT id, level, kind, en, bn, pop, villages, x, y, parent, bn_src, n FROM places WHERE parent = ? ORDER BY level, kind, n, en').all(id);
      const counts = {};
      for (const c of sql('SELECT grp, type, n FROM counts WHERE place = ? ORDER BY n DESC').all(id)) (counts[c.grp] ??= {})[c.type] = c.n;
      const siblings = level === 5  // the map shows the other villages of the same union
        ? sql('SELECT id, en, bn, pop, x, y FROM places WHERE parent = ? AND level = 5 AND x IS NOT NULL').all(places.get(id).parent) : undefined;
      return { ...brief(id), ...sql(`SELECT ${DETAIL} FROM places WHERE id = ?`).get(id), level, trail: trail(id), children, siblings, counts, needs: needs(id).map((x) => ({ ...x, in: x.place && brief(x.place) })) };
    });
  },
  records: list,
  record(params) {
    const r = sql(`SELECT ${FIELDS} FROM records r WHERE id = ?`).get(number(params, 'id', 0, 1e9));
    if (!r) throw new Bad('Unknown record');
    return row(r);
  },
  points(params) {
    params.set('pin', '1');
    const f = filters(params);
    return sql(`SELECT r.id, r.x, r.y, r.name FROM ${f.from} ${f.where} LIMIT 1500`).all(...f.args).map((p) => [p.id, p.x, p.y, p.name]);
  },
  /** The same choice as the list, counted for each smaller place: {id: [n, [[type or group, n], ...the three largest]]} */
  spread(params) {
    const f = filters(params), next = LEVELS[Math.max(f.place.level + 1, 2)], kind = params.get('grp') ? 'type' : 'grp';  // the country is shown by district
    if (f.place.level > 3) return {};
    return remember(`s ${next} ${kind} ${f.where} ${f.args}`, () => {
      const out = {};
      for (const c of sql(`SELECT r.${next} id, r.${kind} k, count(*) n FROM ${f.from} ${f.where ? `${f.where} AND` : 'WHERE'} r.${next} IS NOT NULL GROUP BY 1, 2 ORDER BY 3 DESC`).all(...f.args)) {
        const own = out[c.id] ??= [0, []];
        own[0] += c.n;
        if (own[1].length < 3) own[1].push([c.k, c.n]);
      }
      return out;
    });
  },
  search(params) {
    const out = list(params), words = tokens(params.get('q') || '');
    out.places = words.length && !number(params, 'offset', 0, 1e6) ? findPlaces(words, params.get('place'), 8) : [];
    if (words.length && out.total < 5 && !out.places.length) out.suggestion = suggest(words);
    return out;
  },
  places: (params) => findPlaces(tokens(params.get('q') || ''), '', 12),
  files: () => files,
};

function findPlaces(words, within, limit) {
  if (!words.length) return [];
  const match = words.map((t) => `${quote(t)}*`).join(' AND ');
  const first = `name : (${quote(words[0])}*)`;
  const scope = within && within !== 'bd' && places.has(within) ? within : null;
  if (scope && places.get(scope).level > 4) return [];
  const column = scope && LEVELS[places.get(scope).level];
  return sql(`SELECT p.id, p.pop FROM place_words JOIN places p ON p.id = place_words.id
      WHERE place_words MATCH ? ${scope ? `AND p.${column} = ?` : ''}
      ORDER BY (lower(p.en) = ? OR p.bn = ?) AND p.level < 5 DESC, p.level, bm25(place_words, 0, 10, 1), p.pop DESC LIMIT ?`)
    .all(...[`(${first}) AND (${match})`, scope, words.join(' '), words.join(' '), limit].filter((x) => x !== null))
    .map((p) => ({ ...brief(p.id), pop: p.pop, trail: trail(p.id).slice(1, -1).reverse() }));
}

// ---------------------------------------------------------------- downloads
const name = (id, lang) => (id ? places.get(id)[lang] : '');
const COLUMNS = {
  records: ['category', 'type', 'name', 'name_bn', 'designation', 'designation_en', 'office', 'phone', 'email', 'website', 'address', 'lat', 'lon',
    'division', 'district', 'upazila', 'union_or_ward', 'village', 'division_bn', 'district_bn', 'upazila_bn', 'union_or_ward_bn', 'village_bn',
    'location_from', 'source_url'],
  places: ['level', 'kind', 'name', 'name_bn', 'name_bn_from', 'division', 'district', 'upazila', 'union_or_ward', 'division_bn', 'district_bn',
    'upazila_bn', 'union_or_ward_bn', 'mauza', 'population', 'households', 'villages', 'lat', 'lon', 'website'],
};
const BASIS = { source: 'source', coordinates: 'coordinates', text: 'address text', '': '' };
const BN_FROM = { dlrs: 'land survey list', union_list: 'union website', same_name: 'same name elsewhere', words: 'built from known words', ai: 'machine transliteration' };
const HIGH = ['division', 'district', 'upazila', 'area'];
const flat = {
  records: (r) => [GROUPS[r.grp][0], TYPES[r.type][0], r.name, r.bn, r.title, r.title_en, r.office, r.phone, r.email, r.web, r.address, r.lat, r.lon,
    ...[...HIGH, 'village'].map((k) => name(r[k], 'en')), ...[...HIGH, 'village'].map((k) => name(r[k], 'bn')), BASIS[r.basis] ?? r.basis, r.source],
  places: (p) => [LEVELS[p.level] === 'area' ? 'union' : LEVELS[p.level], p.kind, p.en, p.bn, BN_FROM[p.bn_src] ?? '', ...HIGH.map((k) => name(p[k], 'en')),
    ...HIGH.map((k) => name(p[k], 'bn')), p.mauza ?? '', p.pop ?? '', p.hh ?? '', p.villages ?? '', p.lat ?? '', p.lon ?? '', p.url ?? ''],
};

const csvCell = (v) => { const s = String(v); return `"${(/^[=@\t]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`; };  // = and @ would run as formulas
const xmlText = (v) => String(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const escaped = (v) => String(v).replaceAll('\\', '\\\\');
const object = (cols, v) => Object.fromEntries(cols.map((c, i) => [c, v[i] === '' ? null : v[i]]));
const FORMATS = {
  csv: { type: 'text/csv; charset=utf-8', head: (c) => `\ufeff${c.map(csvCell).join()}\r\n`, line: (c, v) => `${v.map(csvCell).join()}\r\n` },
  json: { type: 'application/json', head: () => '[\n', line: (c, v, i) => (i ? ',\n' : '') + JSON.stringify(object(c, v)), foot: '\n]\n' },
  geojson: { type: 'application/geo+json', pins: true, head: () => '{"type":"FeatureCollection","features":[\n', foot: '\n]}\n',
    line: (c, v, i) => (i ? ',\n' : '') + JSON.stringify({ type: 'Feature', geometry: { type: 'Point', coordinates: [Number(v[c.indexOf('lon')]), Number(v[c.indexOf('lat')])] }, properties: object(c, v) }) },
  xml: { type: 'application/xml', head: () => '<?xml version="1.0" encoding="utf-8"?>\n<rows>\n', foot: '</rows>\n',
    line: (c, v) => `  <row>${c.map((k, i) => (v[i] === '' ? `<${k}/>` : `<${k}>${xmlText(v[i])}</${k}>`)).join('')}</row>\n` },
  sql: { type: 'application/sql; charset=utf-8',
    head: (c, t) => `SET NAMES utf8mb4;\nCREATE TABLE \`${t}\` (\n  \`id\` int NOT NULL AUTO_INCREMENT PRIMARY KEY,\n${c.map((k) => `  \`${k}\` text`).join(',\n')}\n) DEFAULT CHARSET=utf8mb4;\n`,
    line: (c, v, i, t) => `${i % 400 ? ',' : `${i ? ';\n' : ''}INSERT INTO \`${t}\` (${c.map((k) => `\`${k}\``).join()}) VALUES\n`}(${v.map((x) => (x === '' ? 'NULL' : `'${escaped(x).replaceAll("'", "''")}'`)).join()})${''}`,
    foot: ';\n' },
  php: { type: 'application/x-httpd-php; charset=utf-8', head: () => '<?php\nreturn array(\n', foot: ');\n',
    line: (c, v) => `  array(${c.map((k, i) => `'${k}' => ${v[i] === '' ? 'null' : `'${escaped(v[i]).replaceAll("'", "\\'")}'`}`).join(', ')}),\n` },
};

function selection(params) {
  if (params.get('set') !== 'places') {
    const f = filters(params);
    return { set: 'records', place: f.place, query: `SELECT ${FIELDS} FROM ${f.from} ${f.where}`, order: '', args: f.args, count: `SELECT count(*) n FROM ${f.from} ${f.where}` };
  }
  const place = places.get(params.get('place') || 'bd');
  const level = LEVELS.indexOf(params.get('level') === 'union' ? 'area' : params.get('level') || 'district');
  if (!place || level < 1) throw new Bad('Unknown place or level');
  const where = ['level = ?'], args = [level];
  if (place.level > level) throw new Bad(`${place.en} has no smaller places of that kind`);
  if (place.level) where.push(place.level === level ? 'id = ?' : `${LEVELS[place.level]} = ?`), args.push(place.id);
  if (params.get('pin') === '1') where.push("lat <> ''");
  const text = `FROM places WHERE ${where.join(' AND ')}`;
  return { set: 'places', place, level: LEVELS[level], query: `SELECT * ${text}`, order: ' ORDER BY division, district, upazila, area, en', args, count: `SELECT count(*) n ${text}` };
}
api.preview = (params) => {
  const s = selection(params);
  const total = remember(`c ${s.count} ${s.args}`, () => sql(s.count).get(...s.args).n);
  return { total, columns: COLUMNS[s.set], rows: sql(`${s.query}${s.order} LIMIT 6`).all(...s.args).map(flat[s.set]) };
};

let exporting = 0;
async function download(params, res, gzip) {
  const format = FORMATS[params.get('format') || 'csv'];
  if (!format) throw new Bad('Unknown format');
  if (format.pins) params.set('pin', '1');
  const s = selection(params), cols = COLUMNS[s.set];  // index order: sorting 100,000 rows first would hold up everyone else
  if (exporting >= 6) throw Object.assign(new Bad('Several downloads are already running. Try again in a minute.'), { status: 503 });
  const title = `${s.place.en}-${s.set === 'places' ? `${s.level === 'area' ? 'union' : s.level}s` : (params.get('grp') || 'all').replaceAll(',', '-')}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 80);
  res.writeHead(200, { ...SAFE, 'content-type': format.type, 'content-disposition': `attachment; filename="thikana-${title}.${params.get('format') || 'csv'}"`,
    ...(gzip ? { 'content-encoding': 'gzip' } : {}) });
  const out = gzip ? createGzip({ level: 4 }) : res;
  if (gzip) out.pipe(res);
  let open = true;
  const closed = new Promise((done) => { res.on('close', () => { open = false; out.destroy(); done(); }); });
  const table = `thikana_${s.set}`;
  exporting++;
  try {
    let text = format.head(cols, table), i = 0;
    for (const r of db.prepare(s.query + s.order).iterate(...s.args)) {
      text += format.line(cols, flat[s.set](r), i++, table);
      if (text.length > 30000) {
        if (!out.write(text)) await Promise.race([new Promise((done) => { out.once('drain', done); }), closed]);
        await new Promise(setImmediate);  // let other visitors in
        if (!open) return;
        text = '';
      }
    }
    if (!i && params.get('format') === 'sql') text += '-- nothing matched';
    out.end(text + (format.foot ?? ''));
  } finally {
    exporting--;
  }
}

// complete tables exactly as published, plus zipped bundles
const files = { tables: [], bundles: [] };
const filePaths = new Map();
for (const folder of existsSync(REPO) ? readdirSync(REPO, { withFileTypes: true }).filter((d) => d.isDirectory()) : []) {
  const formats = {};
  for (const ext of ['csv', 'json', 'sql', 'xml', 'php']) {
    const file = path.join(REPO, folder.name, `${folder.name}.${ext}`);
    if (existsSync(file)) formats[ext] = statSync(file).size, filePaths.set(`${folder.name}.${ext}`, file);
  }
  if (Object.keys(formats).length) files.tables.push({ name: folder.name, formats });
}
for (const f of existsSync(BUNDLES) ? readdirSync(BUNDLES) : []) {
  files.bundles.push({ name: f, size: statSync(path.join(BUNDLES, f)).size });
  filePaths.set(f, path.join(BUNDLES, f));
}

// ---------------------------------------------------------------- HTTP
const SAFE = {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'SAMEORIGIN',
  'content-security-policy': "default-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'self'",
};
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const PAGES = new Set(['/', '/search', '/download', '/about']);
const assets = new Map();

function asset(file) {
  const { mtimeMs } = statSync(file);
  let a = assets.get(file);
  if (a?.mtimeMs !== mtimeMs) {
    const body = readFileSync(file), ext = path.extname(file);
    a = { mtimeMs, body, type: MIME[ext] ?? 'application/octet-stream', etag: `"${createHash('sha1').update(body).digest('base64url').slice(0, 20)}"`,
      zipped: ext === '.woff2' || ext === '.png' ? null : gzipSync(body, { level: 9 }), keep: ext === '.woff2' ? 'public, max-age=31536000' : 'no-cache' };
    assets.set(file, a);
  }
  return a;
}

function send(req, res, status, body, type, extra = {}) {
  res.writeHead(status, { ...SAFE, 'content-type': type, 'content-length': body.length, vary: 'accept-encoding', ...extra });
  res.end(req.method === 'HEAD' ? undefined : body);
}

export async function handle(req, res) {
  const gzip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  const json = (status, data) => {
    let body = Buffer.from(JSON.stringify(data));
    const small = body.length < 1000 || !gzip;
    if (!small) body = gzipSync(body, { level: 5 });
    send(req, res, status, body, 'application/json', { ...(small ? {} : { 'content-encoding': 'gzip' }), 'cache-control': status === 200 ? 'public, max-age=300' : 'no-store' });
  };
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'Only GET is supported' });
    const url = new URL(req.url, 'http://x');
    const where = decodeURIComponent(url.pathname);
    if ((url.searchParams.get('q') || '').length > 200) throw new Bad('That search is too long');
    if ((where === '/api/export' || where.startsWith('/files/')) && url.searchParams.get('promise') !== 'legal') {  // js/promise.js adds it once the visitor has promised
      return res.writeHead(302, { ...SAFE, location: '/download', 'cache-control': 'no-store' }).end();
    }
    if (where === '/api/export') return await download(url.searchParams, res, gzip);
    if (where.startsWith('/api/')) {
      const call = where.slice(5);
      if (!Object.hasOwn(api, call)) return json(404, { error: 'Unknown address' });
      return json(200, api[call](url.searchParams));
    }
    if (where.startsWith('/files/')) {
      const file = filePaths.get(where.slice(7));
      if (!file) return json(404, { error: 'Unknown file' });
      res.writeHead(200, { ...SAFE, 'content-type': 'application/octet-stream', 'content-length': statSync(file).size,
        'content-disposition': `attachment; filename="${path.basename(file)}"` });
      if (req.method === 'HEAD') return res.end();
      const stream = createReadStream(file);
      res.on('close', () => stream.destroy());
      return void stream.on('error', () => res.destroy()).pipe(res);
    }
    let file = PAGES.has(where) ? path.join(PUBLIC, 'index.html') : path.join(PUBLIC, where), status = 200;
    if (!file.startsWith(PUBLIC + path.sep) || !existsSync(file) || !statSync(file).isFile()) {
      if (!/text\/html/.test(req.headers.accept ?? '')) return json(404, { error: 'Page not found' });
      [file, status] = [path.join(PUBLIC, 'index.html'), 404];  // a person followed a wrong link: the page itself explains
    }
    const a = asset(file), zip = gzip && a.zipped;
    const headers = { etag: a.etag, 'cache-control': a.keep, ...(zip ? { 'content-encoding': 'gzip' } : {}) };
    if (status === 200 && req.headers['if-none-match'] === a.etag) return res.writeHead(304, { ...SAFE, ...headers }).end();
    send(req, res, status, zip ? a.zipped : a.body, a.type, headers);
  } catch (error) {
    if (res.headersSent) return res.destroy();
    if (error instanceof Bad || error instanceof URIError) return json(error.status ?? 400, { error: error.message });
    console.error(req.url, error);
    json(500, { error: 'Something went wrong on the server' });
  }
}

if (process.argv[1] === import.meta.filename) {
  const port = Number(process.env.PORT || 8080), host = process.env.HOST || '127.0.0.1';
  createServer(handle).listen(port, host, () => console.log(`Thikana is running at http://${host}:${port}`));
}

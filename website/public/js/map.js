// The clickable map: the place in view stands out from a pale sheet. The darker a part, the more entries it has; the number says how many.
// Shapes share one plane (see build/build_map.py), so zooming is only a change of transform.
import { $, calm, get, h, icon, phone } from './dom.js';
import { nameOf, num, t } from './i18n.js';

const NS = 'http://www.w3.org/2000/svg';
const el = { map: $('map'), svg: $('svg'), world: $('world'), labels: $('labels'), tip: $('tip'), stage: $('stage'), legend: $('legend'), recentre: $('recentre'), locate: $('locate'), hint: $('map-hint') };
const layers = Object.fromEntries(['country', 'upazila', 'area', 'points'].map((k) => {
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('class', `layer-${k}`);
  el.world.append(g);
  return [k, g];
}));
const view = { x: 50000, y: 68000, k: 0.004 };
let country = [], divisions = [], current = null, home = null, flight = 0, drawn = '', labelled = [], choose = () => {}, choosePin = () => {}, turn = 0, you = null, named = new Set(), size = { w: 0, h: 0 }, pins = [], numbers = { of: '', by: {}, divisions: {} };

const svg = (name, attrs) => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};
const shape = (item, cls, i = 0) => {
  const p = svg('path', { d: item.d, class: cls });
  if (item.id) p.dataset.id = item.id;
  p.style.setProperty('--i', Math.min(i, 24));  // 75 wards must not take three seconds to appear
  p.item = item;
  return p;
};

/** Which border belongs to which shapes. Neighbours share their border points exactly. */
function borders(items) {
  const owner = new Map(), rings = [];
  for (const item of items) {
    for (const part of item.d.split('M')) {
      const n = part.match(/-?\d+/g)?.map(Number);
      if (!n || n.length < 6) continue;
      const ring = [[n[0], n[1]]];
      for (let i = 2; i < n.length; i += 2) ring.push([ring.at(-1)[0] + n[i], ring.at(-1)[1] + n[i + 1]]);
      ring.push(ring[0]);
      const keys = ring.slice(1).map((b, i) => { const a = ring[i]; return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? `${a}|${b}` : `${b}|${a}`; });
      for (const key of keys) owner.set(key, [...(owner.get(key) ?? []), item]);
      rings.push([ring, keys]);
    }
  }
  return { owner, rings };
}
/** The borders between divisions as one line. */
function seams(items) {
  const { owner, rings } = borders(items), done = new Set();
  let d = '';
  for (const [ring, keys] of rings) keys.forEach((key, i) => {
    const [a, b] = owner.get(key);
    if (!b || a.v === b.v || done.has(key)) return;
    done.add(key);
    d += `M${ring[i]}l${ring[i + 1][0] - ring[i][0]} ${ring[i + 1][1] - ring[i][1]}`;
  });
  return d;
}

// the place in view as a slab: its thickness below, a white rim, then the coloured parts on top
const slab = ['slab', 'rim'].map((cls) => svg('path', { class: cls }));
function raise(items, above, before = null) {
  for (const part of slab) {
    part.setAttribute('d', items.map((i) => i.d).join(''));
    above.insertBefore(part, before);
  }
}

function place() {
  el.world.setAttribute('transform', `translate(${size.w / 2 - view.x * view.k} ${size.h / 2 - view.y * view.k}) scale(${view.k})`);
  slab[0].setAttribute('transform', `translate(0 ${(phone.matches ? 5 : 8) / view.k})`);
}
const toScreen = ([x, y]) => [(x - view.x) * view.k + size.w / 2, (y - view.y) * view.k + size.h / 2];

/** The part of the map that no panel covers; the style sheet says where it is. */
const stage = () => { const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = el.stage; return { x, y, w, h, middle: [x + w / 2, y + h / 2] }; };
function frame([x0, y0, x1, y1]) {
  const free = stage(), k = Math.min(free.w / Math.max(x1 - x0, 1), free.h / Math.max(y1 - y0, 1), 0.6);
  return { x: (x0 + x1) / 2 - (free.middle[0] - size.w / 2) / k, y: (y0 + y1) / 2 - (free.middle[1] - size.h / 2) / k, k };
}

function fly(to, done) {
  cancelAnimationFrame(flight);
  const from = { ...view }, far = Math.abs(Math.log(to.k / from.k)), time = calm.matches ? 0 : Math.min(520 + far * 190, 1000), start = performance.now();
  el.labels.classList.add('away');
  el.tip.hidden = true;  // what lies under the pointer is about to change
  const step = (now) => {
    const p = time ? Math.min((now - start) / time, 1) : 1, e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
    view.k = from.k * (to.k / from.k) ** e;
    // moving the centre in step with 1/k keeps the target on a straight line across the screen
    const s = Math.abs(1 / to.k - 1 / from.k) > 1e-6 ? (1 / view.k - 1 / from.k) / (1 / to.k - 1 / from.k) : e;
    view.x = from.x + (to.x - from.x) * s;
    view.y = from.y + (to.y - from.y) * s;
    if (p === 1) Object.assign(view, to);
    place();
    if (p < 1) flight = requestAnimationFrame(step);
    else done();
  };
  flight = requestAnimationFrame(step);
}

function settle() {
  for (const c of layers.points.children) c.setAttribute('r', c.dataset.size / view.k);
  drawLabels();
  el.labels.classList.remove('away');
}

/** How many entries a shape has, or undefined where nothing was counted. */
function amount(item) {
  if (numbers.of !== current?.id || current.level > 3) return undefined;
  if (byDivision()) return numbers.divisions[item.v];
  const inside = current.level === 0 || (current.level === 1 ? item.v === current.id : current.level === 2 ? !item.v && !item.u : item.u === current.id);
  return inside && item.id ? numbers.by[item.id]?.n ?? 0 : undefined;
}
/** Five shades by rank, not by size: Dhaka alone would leave every other district white. */
function shade() {
  const parts = [...el.world.querySelectorAll('.land')], counted = [...new Set(parts.map((p) => amount(p.item)).filter((n) => n !== undefined))].sort((a, b) => a - b);
  for (const p of parts) {
    const n = amount(p.item);
    n === undefined ? delete p.dataset.q : p.dataset.q = counted.length < 2 ? 2 : Math.round(counted.indexOf(n) / (counted.length - 1) * 4);
  }
  el.legend.hidden = counted.length < 2;
  if (counted.length > 1) [$('least').textContent, $('most').textContent] = [num(counted[0]), num(counted.at(-1))];
}
/** by: {id: {n, top: [[name, n], ...]}} for the parts of the place `of`. */
export function drawNumbers(of, by, what) {
  numbers = { of, by, what, divisions: {} };
  for (const d of country) numbers.divisions[d.v] = (numbers.divisions[d.v] ?? 0) + (by[d.id]?.n ?? 0);
  if (current?.id !== of) return;  // show() will do it
  shade();
}

const ruler = document.createElement('canvas').getContext('2d');
const NUDGES = [0, -13, 13, -22, 22].flatMap((y) => [0, -12, 12, -24, 24].map((x) => [x, y])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
function drawLabels() {
  const free = stage(), many = labelled.length > 40 && !labelled[0].dot, px = many ? 12 : phone.matches ? 13 : 14, tall = px / 2 + 1;
  const shapes = new Map([...el.world.querySelectorAll('.land')].map((p) => [p.item, p]));
  ruler.font = `600 ${px}px Anek, sans-serif`;
  const place = (items) => {
    const kept = [], left = [];
    for (const item of items) {
      const [cx, cy] = toScreen(item.c), w = ruler.measureText(nameOf(item)).width, shape = shapes.get(item);
      if (item.b && !many && (item.b[2] - item.b[0]) * view.k < w * 0.62) continue;  // much wider than its own shape
      const spot = (item.dot ? [[0, 14]] : shape ? NUDGES : NUDGES.filter(([x]) => !x).slice(0, 3)).find(([dx, dy]) => {
        const x = cx + dx, y = cy + dy;
        return x - w / 2 > free.x - 40 && x + w / 2 < free.x + free.w + 40 && y > free.y - 6 && y < size.h - 34
          && !kept.some((o) => Math.abs(x - o.x) < (w + o.w) / 2 + 4 && Math.abs(y - o.y) < tall * 2)
          && (!shape || !(dx || dy) || shape.isPointInFill(new DOMPoint(item.c[0] + dx / view.k, item.c[1] + dy / view.k)));  // a moved name still stands on its own land
      });
      spot ? kept.push({ item, w, x: cx + spot[0], y: cy + spot[1] }) : left.push(item);
    }
    return { kept, left };
  };
  let best = place(labelled);
  if (many) {  // 64 names: the division capitals first, then the small districts, which have the least room; what is left out goes earlier in the next try
    const capitals = labelled.filter((d) => divisions.some((v) => v.v === d.v && v.en === d.en)), first = (items) => [...new Set([...capitals, ...items])];
    let order = first([...labelled].reverse());
    best = { kept: [] };
    for (let i = 0; i < 12 && best.kept.length < labelled.length; i++) {
      const now = place(order);
      if (now.kept.length > best.kept.length) best = now;
      order = first([...now.left, ...order]);
    }
  }
  named = new Set(best.kept.map(({ item }) => item.id));
  el.labels.classList.toggle('many', many);
  el.labels.replaceChildren(...best.kept.map(({ item, x, y }) => {
    const label = h(`span${item.dot ? '.dot' : ''}${item.far ? '.far' : ''}${item.id === current?.id ? '.now' : ''}`, nameOf(item));
    label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    return label;
  }));
}

const wide = (items) => items.reduce((a, { b }) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], [1e9, 1e9, -1e9, -1e9]);
const area = ({ b }) => (b[2] - b[0]) * (b[3] - b[1]);
/** On a phone the 64 districts are too small to hit, so the country is chosen by division first. */
const byDivision = () => phone.matches && current?.level === 0;

/** Show a place (an answer of /api/place). Returns "noShape" or "noPoint" when the map has to show its parent. */
export async function show(p) {
  const at = Object.fromEntries(p.trail.map((x) => [['country', 'division', 'district', 'upazila', 'area', 'village'][x.level], x]));
  const mine = ++turn;
  const file = at.district && await get(`/map/${at.district.id}.json`);
  if (mine !== turn) return '';  // a later click won
  const same = current?.id === p.id;
  current = p;
  el.tip.hidden = true;
  let note = '';
  el.map.dataset.division = at.division?.id ?? '';

  for (const path of layers.country.querySelectorAll('.land')) {
    const own = path.item.id === at.district?.id, inDivision = !at.division || path.item.v === at.division.id;
    path.classList.toggle('open', own);
    path.classList.toggle('dim', at.district ? !own : !inDivision);
  }

  const key = at.district?.id ?? '';
  if (key !== drawn) {
    const items = file ? [...file.u].sort((a, b) => a.c[0] - b.c[0]) : [];
    layers.upazila.replaceChildren(...items.map((u, i) => shape(u, 'land upazila', i)));
    drawn = key;
  }
  const up = file?.u.find((u) => u.id === at.upazila?.id);
  for (const path of layers.upazila.querySelectorAll('.land')) {
    path.classList.toggle('open', path.item === up);
    path.classList.toggle('dim', Boolean(up) && path.item !== up);
  }
  const inside = up ? file.a.filter((a) => a.u === up.id) : [];
  if (layers.area.dataset.of !== (up?.id ?? '')) {
    layers.area.dataset.of = up?.id ?? '';
    const items = [...inside].sort((a, b) => a.c[0] - b.c[0]);
    layers.area.replaceChildren(...items.map((a, i) => shape(a, `land area${a.id ? '' : ' blank'}`, i)));
  }
  const spot = inside.find((a) => a.id === at.area?.id);
  const areas = [...layers.area.querySelectorAll('.land')], spotted = areas.find((path) => path.item === spot && spot);
  for (const path of areas) {
    path.classList.toggle('dim', Boolean(spot) && path.item !== spot);
    path.classList.toggle('chosen', path === spotted);
  }

  if (spotted) {
    layers.area.append(spotted);
    raise([spot], layers.area, spotted);
  } else if (up) raise([up], layers.upazila);
  else if (at.district) raise(country.filter((d) => d.id === at.district.id), layers.country);
  else {  // the districts around a division lie below it
    const own = [...layers.country.querySelectorAll('.land:not(.dim)')], seam = layers.country.querySelector('.seam');
    if (own.length < country.length) for (const path of own) layers.country.insertBefore(path, seam);
    raise(own.map((path) => path.item), layers.country, layers.country.querySelector('.land:not(.dim)'));
  }

  const divided = byDivision();
  el.map.classList.toggle('divided', divided);
  if (at.area && !spot) note = 'noShape';
  else if (up && !spot && inside.some((a) => !a.id)) note = 'greyAreas';

  let target;
  if (p.level === 5 && p.x !== null) {
    const r = 900;  // about 4 km
    target = [p.x - r, p.y - r, p.x + r, p.y + r];
  } else {
    if (p.level === 5 && !note) note = 'noPoint';
    const own = spot ?? up ?? (at.district && country.find((d) => d.id === at.district.id));
    target = own ? own.b : wide(at.division ? country.filter((d) => d.v === at.division.id) : country);
  }

  el.map.classList.toggle('noted', Boolean(note));  // the note needs room below
  labelled = divided ? divisions : !at.district ? country.filter((d) => !at.division || d.v === at.division.id) : !up ? file.u : inside.filter((a) => a.id);
  labelled = [...labelled].sort((a, b) => area(b) - area(a));
  if (p.level >= 4) {
    const villages = p.level === 4 ? p.children : p.siblings ?? [];
    labelled = villages.filter((v) => v.x !== null).map((v) => ({ ...v, c: [v.x, v.y], dot: true })).sort((a, b) => (b.id === p.id) - (a.id === p.id) || b.pop - a.pop).concat(inside.filter((a) => a.id && a !== spot).map((a) => ({ ...a, far: true })));  // neighbours, to step across
  }
  el.svg.setAttribute('aria-label', `${t('map')}: ${nameOf(p)}`);
  el.hint.textContent = t(divided ? 'tapDivision' : 'clickDistrict');
  el.hint.hidden = p.level > 0;
  drawPoints(same ? pins : []);
  shade();
  home = frame(target);
  el.recentre.hidden = true;
  fly(home, settle);
  return note;
}

/** pins: [[id, x, y, name], ...] of the open subject; villages of the open union are always there. */
export function drawPoints(list) {
  pins = list;
  const villages = current?.level >= 4 ? (current.level === 4 ? current.children : current.siblings ?? []).filter((v) => v.x !== null) : [];
  const dot = (cls, x, y, r, data, label) => {
    const c = svg('circle', { class: cls, cx: x, cy: y, r: r / view.k });
    c.dataset.size = r;
    Object.assign(c.dataset, data);
    c.label = label;
    return c;
  };
  const r = (pins.length > 500 ? 3 : pins.length > 120 ? 3.5 : 6) - (phone.matches && pins.length > 120 ? 0.8 : 0);  // many pins: smaller, so the map stays readable
  layers.points.replaceChildren(
    ...pins.map(([id, x, y, label]) => dot('pin', x, y, r, { pin: id }, label)),
    ...villages.map((v) => dot(`village${v.id === current.id ? ' now' : ''}`, v.x, v.y, v.id === current.id ? 9 : 5, { id: v.id }, v)),
    ...(you ? [dot('you', ...you, 8, {}, t('youAreHere'))] : []));
}
export function pickPin(id) {
  for (const c of layers.points.children) c.classList.toggle('picked', c.dataset.pin === String(id));
  const picked = layers.points.querySelector('.picked');
  if (picked) layers.points.append(picked);  // above its neighbours
}
export function focusOn(x, y) {
  home = frame([x - 700, y - 700, x + 700, y + 700]);
  fly(home, settle);
}
export function relabel() {
  if (labelled.length) drawLabels();
}

// ---------------------------------------------------------------- pointer
const fingers = new Map();
let moved = 0, sideways = 0;
const local = (e) => { const r = el.map.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function nudge(dx, dy) {
  view.x -= dx / view.k;
  view.y -= dy / view.k;
}
const zoomed = ([sx, sy], factor) => {
  const k = Math.min(Math.max(view.k * factor, 0.0025), 1.5), x = (sx - size.w / 2) / view.k + view.x, y = (sy - size.h / 2) / view.k + view.y;
  return { x: x - (sx - size.w / 2) / k, y: y - (sy - size.h / 2) / k, k };
};
const zoomAt = (at, factor) => Object.assign(view, zoomed(at, factor));
for (const [id, factor] of [['closer', 1.7], ['farther', 1 / 1.7]]) $(id).addEventListener('click', () => { el.recentre.hidden = false; fly(zoomed(stage().middle, factor), settle); });
function handMoved() {
  cancelAnimationFrame(flight);
  place();
  settle();
  el.recentre.hidden = false;
}
let quiet;
/** A short message on the map that goes away by itself. */
export function say(text) {
  const box = $('map-say');
  box.textContent = text;
  box.hidden = false;
  clearTimeout(quiet);
  quiet = setTimeout(() => { box.hidden = true; }, 4000);
}
el.svg.addEventListener('pointerdown', (e) => {
  fingers.set(e.pointerId, local(e));
  if (fingers.size === 1) moved = sideways = 0;
});
addEventListener('pointermove', (e) => {
  const before = fingers.get(e.pointerId);
  if (!before) return;
  const now = local(e), others = [...fingers].filter(([id]) => id !== e.pointerId);
  moved += Math.hypot(now[0] - before[0], now[1] - before[1]);
  if (others.length) {  // two fingers: pinch and drag; one finger scrolls the page
    const o = others[0][1], gap = (a) => Math.hypot(a[0] - o[0], a[1] - o[1]) || 1;
    zoomAt([(now[0] + o[0]) / 2, (now[1] + o[1]) / 2], gap(now) / gap(before));
    nudge((now[0] - before[0]) / 2, (now[1] - before[1]) / 2);
    moved += 10;
    handMoved();
  } else if (e.pointerType === 'mouse' && moved > 5) {
    nudge(now[0] - before[0], now[1] - before[1]);
    el.map.classList.add('dragging');
    handMoved();
  } else if (e.pointerType === 'touch') {
    sideways += now[0] - before[0];
    if (Math.abs(sideways) > 40) sideways = 0, say(t('twoFingers'));
  }
  fingers.set(e.pointerId, now);
});
for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => { fingers.delete(e.pointerId); el.map.classList.remove('dragging'); });
el.map.addEventListener('wheel', (e) => {
  e.preventDefault();
  zoomAt(local(e), Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004));
  handMoved();
}, { passive: false });

/** A fingertip is wider than a dot: take the nearest dot within reach, unless so many are shown that every tap would hit one. */
function nearestDot(e) {
  if (e.pointerType === 'mouse' || layers.points.children.length > 120) return null;
  const [x, y] = local(e);
  let best = null, reach = 18;
  for (const c of layers.points.children) {
    const [cx, cy] = toScreen([c.getAttribute('cx'), c.getAttribute('cy')]), d = Math.hypot(cx - x, cy - y);
    if (d < reach) [best, reach] = [c, d];
  }
  return best;
}
el.svg.addEventListener('click', (e) => {
  if (moved > 8) return;
  const hit = nearestDot(e) ?? e.target, { id, pin } = hit.dataset ?? {};
  if (pin) choosePin(Number(pin));
  else if (id) choose(byDivision() ? hit.item.v : id);
});
el.recentre.addEventListener('click', () => { el.recentre.hidden = true; fly(home, settle); });

el.svg.addEventListener('pointerover', (e) => {
  const what = e.target.item ?? e.target.label;
  if (e.pointerType !== 'mouse' || !what || el.labels.classList.contains('away') || (e.target.item && (!e.target.item.id || (named.has(e.target.item.id) && amount(e.target.item) === undefined)))) return void (el.tip.hidden = true);
  const n = e.target.item && amount(what), top = n > 0 && numbers.by[what.id]?.top;
  el.tip.classList.toggle('counted', n !== undefined && n !== null);
  el.tip.replaceChildren(h('strong', typeof what === 'string' ? what : nameOf(what)), typeof what === 'object' && what.pop ? h('span', `${num(what.pop)} ${t('people')}`) : '',
    ...(n >= 0 ? [h('p', h('b', num(n)), h('span', numbers.what))] : []),
    ...(top ? top.map(([name, part]) => {
      const bar = h('i');
      bar.style.width = `${Math.max(part / n * 100, 2)}%`;
      return h('div', h('span', name), h('span', num(part)), h('em', bar));
    }) : []));
  el.tip.hidden = false;
  followTip(e);
});
el.svg.addEventListener('pointermove', followTip);
function followTip(e) {
  const [x, y] = local(e);
  el.tip.style.transform = `translate(${x + 18 + el.tip.offsetWidth > stage().x + stage().w + 40 ? x - el.tip.offsetWidth - 18 : x + 18}px, ${Math.max(y - el.tip.offsetHeight - 10, 8)}px)`;
}
el.svg.addEventListener('pointerleave', () => { el.tip.hidden = true; });

// ---------------------------------------------------------------- "my location": worked out in the browser, never sent
const mercator = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const toPlane = (lat, lon) => { const k = 100000 / (4.7 * Math.PI / 180); return [((lon - 88) * Math.PI / 180) * k, (mercator(26.7) - mercator(lat)) * k]; };  // as build/build_map.py
const holds = (item, [x, y]) => x >= item.b[0] && x <= item.b[2] && y >= item.b[1] && y <= item.b[3] && ruler.isPointInPath(new Path2D(item.d), x, y, 'evenodd');
/** The smallest known place around a position, no smaller than its accuracy in metres allows. */
export async function placeAt(lat, lon, accuracy = 0) {
  const spot = toPlane(lat, lon), district = country.find((d) => holds(d, spot));
  if (!district || accuracy > 25000) return district?.id ?? null;
  const file = await get(`/map/${district.id}.json`), up = file.u.find((u) => holds(u, spot));
  if (!up || accuracy > 6000) return district.id;
  const own = accuracy > 1200 ? null : file.a.find((a) => a.id && a.u === up.id && holds(a, spot));
  return own?.id ?? up.id;
}
el.locate.hidden = !(isSecureContext && navigator.geolocation);
el.locate.addEventListener('click', () => {
  el.locate.setAttribute('aria-busy', 'true');
  navigator.geolocation.getCurrentPosition(async ({ coords }) => {
    const id = await placeAt(coords.latitude, coords.longitude, coords.accuracy).catch(() => null);
    el.locate.removeAttribute('aria-busy');
    you = id ? toPlane(coords.latitude, coords.longitude) : null;
    id ? choose(id) : say(t('locateOutside'));
  }, () => { el.locate.removeAttribute('aria-busy'); say(t('locateFailed')); }, { timeout: 12000, maximumAge: 300000, enableHighAccuracy: true });
});

export async function start(onChoose, onPin) {
  [choose, choosePin] = [onChoose, onPin];
  country = await get('/map/bd.json');
  const all = await get('/api/place?id=bd');
  divisions = all.children.filter((c) => c.level === 1).map((v) => {
    const own = country.filter((d) => d.v === v.id), total = own.reduce((a, d) => a + area(d), 0);
    return { ...v, v: v.id, b: wide(own), c: [0, 1].map((i) => own.reduce((a, d) => a + d.c[i] * area(d), 0) / total) };
  });
  const south = [...country].sort((a, b) => b.c[1] - a.c[1]);  // the delta rises from the bay
  layers.country.replaceChildren(...south.map((d, i) => shape(d, 'land district', i)), svg('path', { d: seams(country), class: 'seam' }));
  layers.country.classList.add('rise');
  setTimeout(() => layers.country.classList.remove('rise'), 1600);
  el.locate.prepend(icon('locate'));
  el.recentre.prepend(icon('recentre'));
  $('closer').append(icon('plus'));
  $('farther').append(icon('minus'));
  size = { w: el.map.clientWidth, h: el.map.clientHeight };
  Object.assign(view, frame(wide(country)));
  place();
  let last = `${size.w}`;
  new ResizeObserver(() => {  // phones change the height while scrolling; only a new width needs a new frame
    const now = phone.matches ? `${el.map.clientWidth}` : `${el.map.clientWidth}x${el.map.clientHeight}`;
    if (now === last || !el.map.clientWidth) return;
    last = now;
    size = { w: el.map.clientWidth, h: el.map.clientHeight };
    if (current) show(current);
  }).observe(el.map);
  document.fonts?.ready.then(relabel);
}

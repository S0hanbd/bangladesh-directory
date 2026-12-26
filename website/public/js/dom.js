/** h('a.button', {href, onclick}, ...children): text is always set as text, never as HTML. */
export function h(tag, props, ...children) {
  if (props instanceof Node || typeof props !== 'object' || props === null || Array.isArray(props)) children.unshift(props), props = {};
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'hidden' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(3).filter((c) => c !== null && c !== undefined && c !== false && c !== ''));
  return el;
}
export const $ = (id) => document.getElementById(id);
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const phone = matchMedia('(max-width: 860px)');

const ICONS = {
  call: 'M6.500 3.500h3l1.500 4.500-2 1.500a12 12 0 0 0 5.500 5.500l1.500-2 4.500 1.500v3a2 2 0 0 1-2.200 2A17 17 0 0 1 4.500 5.700a2 2 0 0 1 2-2.200Z',
  pin: 'M12 21.500s7-6 7-11.500a7 7 0 1 0-14 0c0 5.500 7 11.500 7 11.500Zm0-9a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z',
  chevron: 'm6 9.500 6 6 6-6', back: 'm14.500 6-6 6 6 6', close: 'm6.500 6.500 11 11m0-11-11 11', search: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13Zm5-1.500 5 5',
  next: 'm9.500 6 6 6-6 6', locate: 'M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM12 2v4m0 12v4M2 12h4m12 0h4', copy: 'M8.500 8.500h11v11h-11zM15.500 8.500v-4h-11v11h4', share: 'M12 15V3.500m-4 4 4-4 4 4M5 12v8h14v-8', check: 'm5 12.500 4.500 4.500L19 7.500',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', recentre: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5', every: 'M4.500 4.500h6v6h-6zM13.500 4.500h6v6h-6zM4.500 13.500h6v6h-6zM13.500 13.500h6v6h-6z',
  download: 'M12 3.500v11.500m-4.500-4.500 4.500 4.500 4.500-4.500M4.500 20h15',
  mail: 'M3.500 6h17v12h-17zM4 6.500l8 6.500 8-6.500', passport: 'M6 3.500h12v17H6zM12 13a2.800 2.800 0 1 0 0-5.600 2.800 2.800 0 0 0 0 5.600ZM9.500 17h5',
  // subjects
  officers: 'M12 11.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7.500 9c0-4 3.200-6 7.500-6s7.500 2 7.500 6', leaders: 'm12 3.500 2.600 5.400 5.900.8-4.300 4.100 1.100 5.900-5.300-2.800-5.300 2.800 1.100-5.900L3.500 9.700l5.900-.8z',
  offices: 'M4 20.500h16M6.500 17.500v-7m3.700 7v-7m3.600 7v-7m3.700 7v-7M4 10.500 12 4l8 6.500z', emergency: 'M12 3 5 5.800v5.700c0 4.400 2.900 7.800 7 9.500 4.100-1.700 7-5.100 7-9.500V5.800zM12 8.500v4m0 3v.1',
  health: 'M9.500 4h5v5.500H20v5h-5.500V20h-5v-5.500H4v-5h5.500z', education: 'M2.500 9.500 12 5l9.500 4.500L12 14zM6.500 11.500v5c3 2.500 8 2.500 11 0v-5M21.500 9.500v5.500', utility: 'M13 3 5.500 13.500H11l-.5 7.500 8-11H13z',
  bank: 'M3 7h18v10.500H3zM12 14.500a2.300 2.300 0 1 0 0-4.600 2.300 2.300 0 0 0 0 4.600M6.300 12.200h.1m11.300 0h.1', ngo: 'M8.500 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 19.500C3 16 5.300 14 8.500 14s5.500 2 5.500 5.500M16 11.300a2.600 2.600 0 1 0-.8-5M17 14.200c2.500.3 4 2.200 4 5.300',
  transport: 'M5 4.500h14v12H5zM5 11.500h14M8 16.500V19m8-2.500V19M8 14h.1m7.800 0h.1', culture: 'M12 3v2.500M5 20.500v-8C5 9 12 8 12 5.500 12 8 19 9 19 12.500v8zM9.500 20.500v-4a2.500 2.500 0 0 1 5 0v4',
  shops: 'M4 9.500 5.500 4.500h13L20 9.500a2.700 2.700 0 0 1-5.300 0 2.700 2.700 0 0 1-5.400 0 2.700 2.700 0 0 1-5.300 0ZM5.500 12.500v7.500h13v-7.500', nature: 'M3 8c2.200-2 4-2 6 0s4 2 6 0 4-2 6 0M3 13c2.200-2 4-2 6 0s4 2 6 0 4-2 6 0M3 18c2.200-2 4-2 6 0s4 2 6 0 4-2 6 0',
  fire: 'M12 21a6 6 0 0 0 6-6c0-4.500-4.500-6-4.500-11C9.500 6 6 10 6 15a6 6 0 0 0 6 6Zm0 0a2.700 2.700 0 0 0 2.700-2.700c0-2-2.700-3.300-2.700-3.300s-2.700 1.300-2.700 3.300A2.700 2.700 0 0 0 12 21Z', land: 'm3.500 19.500 5-14h7l5 14zM12 5.500v14M5.700 13h12.600',
};
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', '0 0 24 24'), svg.setAttribute('aria-hidden', 'true'), svg.setAttribute('class', 'icon');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

const answers = new Map();
export async function get(url, signal) {
  if (answers.has(url)) return answers.get(url);
  const res = await fetch(url, { signal });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  if (answers.size > 200) answers.delete(answers.keys().next().value);
  answers.set(url, data);
  return data;
}
/** Copies, and says so on the button itself. */
export async function copy(button, text, done) {
  const before = [...button.childNodes];
  try { await navigator.clipboard.writeText(text); } catch { return void prompt(done, text); }  // no clipboard without https
  button.replaceChildren(icon('check'), done);
  setTimeout(() => button.replaceChildren(...before), 1800);
}
export const query = (values) => new URLSearchParams(Object.entries(values).filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== false)).toString();
export function later(fn, ms) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(fn, ms, ...args); };
}

// Text field that suggests places while typing (used by search and download).
import { get, h, icon, later } from './dom.js';
import { nameOf, t } from './i18n.js';
import { kindOf, placeLine } from './record.js';

let serial = 0;
/** onSearch(text): given when the field may also look for anything else than a place. */
export function placePicker(chosen, onPick, label, onSearch) {
  const id = `place-${++serial}`;
  const list = h('ul.options', { id: `${id}-list`, role: 'listbox', hidden: true });
  const input = h('input', { id, type: 'text', autocomplete: 'off', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': `${id}-list`, 'aria-autocomplete': 'list',
    placeholder: t(onSearch ? 'searchHint' : 'anywhere'), enterkeyhint: onSearch ? 'search' : 'done', value: chosen ? nameOf(chosen) : '' });
  const clear = h('button.clear', { type: 'button', 'aria-label': t('clear'), hidden: !chosen, onclick: () => pick(null) }, icon('close'));
  let found = [], at = -1, asked = 0;
  const close = () => { list.hidden = true; at = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  function pick(p) {
    asked++;
    if (!onSearch) chosen = p;
    input.value = chosen ? nameOf(chosen) : '';
    clear.hidden = !chosen;
    close();
    onPick(p);
  }
  const seek = () => { const q = input.value.trim(); close(); input.value = ''; input.blur(); if (q) onSearch(q); };
  function mark(i) {
    const n = list.querySelectorAll('[role=option]').length;
    at = (i + n) % n;
    [...list.children].forEach((o, n) => o.setAttribute('aria-selected', String(n === at)));
    input.setAttribute('aria-activedescendant', `${id}-${at}`);
    list.children[at].scrollIntoView({ block: 'nearest' });
  }
  const look = later(async () => {
    const mine = ++asked;
    if (!input.value.trim()) return close();
    try {
      const answer = await get(`/api/places?q=${encodeURIComponent(input.value)}`);
      if (mine !== asked) return;
      found = onSearch ? answer.slice(0, 5) : answer;  // room for the last line, which searches everything
    } catch { return; }
    list.replaceChildren(...found.map((p, i) => h('li', { role: 'option', id: `${id}-${i}`, 'aria-selected': 'false', onpointerdown: (e) => e.preventDefault(), onclick: () => pick(p) },
      h('strong', nameOf(p)), h('span', [kindOf(p), placeLine(p.trail)].filter(Boolean).join(', ')))));
    if (onSearch) list.append(h('li.seek', { role: 'option', id: `${id}-${found.length}`, 'aria-selected': 'false', onpointerdown: (e) => e.preventDefault(), onclick: seek }, icon('search'), t('searchFor', { q: input.value.trim() })));
    else if (!found.length) list.replaceChildren(h('li.none', t('nothingFound')));
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }, 160);
  input.addEventListener('input', look);
  input.addEventListener('blur', () => { close(); input.value = chosen ? nameOf(chosen) : ''; });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    if (onSearch && e.key === 'Enter' && (at < 0 || at === found.length)) return e.preventDefault(), seek();
    if (list.hidden || !(found.length || onSearch)) return;
    if (e.key === 'ArrowDown') e.preventDefault(), mark(at + 1);
    if (e.key === 'ArrowUp') e.preventDefault(), mark(at < 0 ? -1 : at - 1);
    if (e.key === 'Enter') e.preventDefault(), pick(found[Math.max(at, 0)]);
  });
  return h('div.field.place-field', h('label', { for: id }, label), h('div.box', onSearch && icon('search'), input, clear, list));
}

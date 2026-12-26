// Every download asks first: the file is reached only through the button that makes the promise.
import { h, icon } from './dom.js';
import { t } from './i18n.js';

/** The server hands out a file only when this is in its address. */
const PROMISED = 'promise=legal';

export function askPromise(url) {
  const box = h('dialog.promise', { 'aria-labelledby': 'promise-title', 'aria-describedby': 'promise-text' });
  const leave = () => { box.close(); box.remove(); };
  box.append(
    h('h2', { id: 'promise-title', tabindex: -1, autofocus: true }, t('promiseTitle')),
    h('p.pledge', { id: 'promise-text' }, t('promiseText')),
    h('p.when', t('publicText')),
    h('div.choices',
      h('a.solid', { href: `${url}${url.includes('?') ? '&' : '?'}${PROMISED}`, download: true, onclick: () => setTimeout(leave) }, icon('download'), t('promiseYes')),
      h('button.quiet', { type: 'button', onclick: leave }, t('cancel'))));
  box.addEventListener('close', () => box.remove());  // Escape
  document.body.append(box);
  box.showModal();
}

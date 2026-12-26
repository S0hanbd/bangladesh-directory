// The one place that holds the contact address. Without an e-mail address the pages point to the project's issues on GitHub.
import { h } from './dom.js';
import { t } from './i18n.js';

export const CONTACT = '';
const ISSUES = 'https://github.com/S0hanbd/bangladesh-directory/issues';

const link = () => CONTACT ? h('a', { href: `mailto:${CONTACT}` }, CONTACT) : h('a', { href: ISSUES, target: '_blank', rel: 'noopener' }, 'GitHub issues');
/** One line for the end of a page. */
export const contactLine = () => h('p.contact-line', h('span', t('contactText')), ' ', link());
/** The last box of the About page. */
export const contactBox = () => h('section.contact-box', { id: 'contact' }, h('h2', t('contactTitle')), h('p', t('contactText')), h('p', link()));

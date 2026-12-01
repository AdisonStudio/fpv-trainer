import { SPONSOR_LINKS } from '../config/sponsor';
import { t } from '../i18n/i18n';
import { h } from './dom';

/** Floating "!" button fixed at the bottom-right (fixed size); click toggles the sponsor/community card. */
export function createSponsor(): void {
  const card = h('div', { class: 'sponsor-card', role: 'dialog' }, h('h3', {}, t('sponsor.title')));
  if (SPONSOR_LINKS.length === 0) card.append(h('p', { class: 'muted' }, t('sponsor.placeholder')));
  else card.append(h('ul', {}, ...SPONSOR_LINKS.map((l) => h('li', {}, h('a', { href: l.url, target: '_blank', rel: 'noopener' }, l.label)))));
  card.hidden = true;
  const button = h('button', { class: 'sponsor-btn', title: t('sponsor.title'), 'aria-label': t('sponsor.title') }, '!');
  const root = h('div', { class: 'sponsor' }, card, button);
  button.addEventListener('click', () => (card.hidden = !card.hidden));
  document.addEventListener('pointerdown', (e) => {
    if (!card.hidden && !root.contains(e.target as Node)) card.hidden = true;
  });
  document.addEventListener('keydown', (e) => e.key === 'Escape' && (card.hidden = true));
  document.body.append(root);
}

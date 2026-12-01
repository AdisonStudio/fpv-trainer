import { t } from '../i18n/i18n';
import { byId, h } from './dom';

/** ⓘ in the title bar: simulation limits (spec: 頁面明示模擬限制), local-only data, licences. */
export function createAbout(): void {
  const dialog = byId<HTMLDialogElement>('about');
  const close = h('button', { onclick: () => dialog.close() }, t('about.close'));
  dialog.append(
    h('h2', {}, t('about.title')),
    h('p', { class: 'warn-text' }, t('about.disclaimer')),
    h('p', {}, t('about.data')),
    h('p', {}, t('about.license'), ' ', h('a', { href: 'LICENSES.txt', target: '_blank', rel: 'noopener' }, t('about.licenses'))),
    h('div', { class: 'actions' }, close),
  );
  byId('about-btn').addEventListener('click', () => dialog.showModal());
}

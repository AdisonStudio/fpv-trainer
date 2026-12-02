import { t, type Key } from '../i18n/i18n';
import type { KeyValueStore } from '../input/profile-store';
import { byId, h } from './dom';

/**
 * ⓘ in the title bar: the help — quick start, how practice works, tips, shareable links — and the
 * disclaimer (spec: 頁面明示模擬限制), local-only data and licences. Opens on Quick Start at the
 * first visit.
 */
const SECTIONS = ['start', 'practice', 'tips', 'links', 'about'] as const;
type Section = (typeof SECTIONS)[number];
export const HELP_SEEN_KEY = 'fpv-trainer.helpSeen';

/** The UI's own labels, so the help names buttons and tabs exactly as they read on screen. */
const labels = () => ({
  menu: t('top.maneuver'), mode: t('top.mode'), version: t('top.version'), rotation: t('side.rotation'),
  demo: t('mode.demo'), segment: t('mode.segment'), practice: t('mode.practice'),
  radioTab: t('tab.controller'), calibrate: t('ctrl.calibrate'), settingsTab: t('tab.settings'), historyTab: t('tab.history'),
});

/** One line per item; a line starting with "?" is a link example, shown as code. */
const lines = (key: Key) => h('ul', {}, ...t(key, labels()).split('\n').map((line) => h('li', {}, line.startsWith('?') ? h('code', {}, line) : line)));

function body(section: Section): Node[] {
  if (section !== 'about') return [lines(`help.${section}.body` as Key)];
  return [
    h('p', { class: 'warn-text' }, t('about.disclaimer')),
    h('p', {}, t('about.data')),
    h('p', {}, t('about.license'), ' ', h('a', { href: 'LICENSES.txt', target: '_blank', rel: 'noopener' }, t('about.licenses'))),
  ];
}

export function createAbout(storage: KeyValueStore | null): void {
  const dialog = byId<HTMLDialogElement>('about');
  const content = h('div', { class: 'help-body' });
  const tabs = SECTIONS.map((s) => h('button', { class: 'help-tab', onclick: () => show(s) }, t(`help.${s}.title` as Key)));
  const show = (section: Section) => {
    SECTIONS.forEach((s, i) => tabs[i]!.classList.toggle('active', s === section));
    content.replaceChildren(...body(section));
  };
  dialog.append(
    h('h2', {}, t('about.title')),
    h('nav', { class: 'help-tabs' }, ...tabs),
    content,
    h('div', { class: 'actions' }, h('button', { onclick: () => dialog.close() }, t('about.close'))),
  );
  byId('about-btn').addEventListener('click', () => {
    show('start');
    dialog.showModal();
  });
  let seen = true;
  try {
    seen = storage?.getItem(HELP_SEEN_KEY) === '1' || storage === null; // no storage: do not open on every visit
    if (!seen) storage?.setItem(HELP_SEEN_KEY, '1');
  } catch (error) {
    console.warn('Help: storage unavailable, so Quick Start is not opened automatically.', error);
  }
  if (!seen) {
    show('start');
    dialog.showModal();
  }
}

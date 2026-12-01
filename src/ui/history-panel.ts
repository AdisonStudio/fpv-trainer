import { t } from '../i18n/i18n';
import type { Attempt } from '../app/attempts';
import { byId, h } from './dom';

/** Attempt history (spec: 歷史清單、選取回放). Newest first. */
export function createHistoryPanel(onSelect: (a: Attempt) => void): (attempts: readonly Attempt[], selected: Attempt | null) => void {
  const root = byId('history-panel');
  const list = h('ol', { reversed: true });
  const note = h('p', { class: 'muted' }, t('history.note'));
  root.append(h('div', {}, h('h2', {}, t('history.title')), note), list);
  let shownLast: Attempt | null | undefined;
  let shownSel: Attempt | null = null;
  return (attempts, selected) => {
    const last = attempts.at(-1) ?? null;
    if (last === shownLast && selected === shownSel) return;
    shownLast = last;
    shownSel = selected;
    list.replaceChildren(...[...attempts].reverse().map((a) => {
      const li = h('li', { onclick: () => onSelect(a), class: a === selected ? 'on' : '' }, a.label);
      if (a.evaluation?.passed) li.append(' ✓');
      return li;
    }));
    if (!attempts.length) list.replaceChildren(h('li', { class: 'muted' }, t('history.empty')));
  };
}

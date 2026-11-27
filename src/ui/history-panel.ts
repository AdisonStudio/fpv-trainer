import type { Attempt } from '../app/attempts';
import { byId, h } from './dom';

/** Attempt history (spec: 歷史清單、選取回放). Newest first. */
export function createHistoryPanel(onSelect: (a: Attempt) => void): (attempts: readonly Attempt[], selected: Attempt | null) => void {
  const root = byId('history-panel');
  const list = h('ol', { reversed: true });
  const note = h('p', { class: 'muted' }, '紀錄只存在這個分頁的記憶體，重新整理會清空（最多 20 筆）。點一筆即可回放。');
  root.append(h('div', {}, h('h2', {}, '歷史紀錄'), note), list);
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
    if (!attempts.length) list.replaceChildren(h('li', { class: 'muted' }, '還沒有紀錄'));
  };
}

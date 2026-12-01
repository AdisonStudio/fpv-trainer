import { t, tOr } from '../i18n/i18n';
import { LEVELS, SKILLS, skillsOf, type SkillEntry, type SkillKind } from '../maneuvers/catalog';
import { maneuverDescription, maneuverName, mistakeName } from '../maneuvers/text';
import type { ManeuverDef } from '../maneuvers/types';
import { byId, h, setText } from './dom';

const KIND_ICON: Record<SkillKind, string> = { path: '◎', rotation: '⟳', mixed: '◐' };

const skillName = (s: SkillEntry): string => (s.maneuver ? maneuverName(s.maneuver) : tOr(`skill.${s.id}.name`, s.name));

/** Description lines for the detail area: what it is, success, versions, notes. */
function details(s: SkillEntry): HTMLElement[] {
  const line = (label: string, text: string) => h('p', {}, h('b', {}, `${label}：`), text);
  const out: HTMLElement[] = [h('p', { class: 'skill-title' }, `${KIND_ICON[s.kind]} ${skillName(s)}　`, h('span', { class: 'muted' }, t(`skill.kind.${s.kind}`)))];
  const m = s.maneuver;
  if (m) out.push(h('p', {}, maneuverDescription(m)));
  else if (s.planned) out.push(h('p', {}, tOr(`skill.${s.id}.desc`, '')), line(t('skill.success'), tOr(`skill.${s.id}.success`, '')));
  const versions = m ? (m.mistakes ?? []).map((x) => mistakeName(m, x)) : (s.planned?.mistakes ?? []).map((x) => tOr(`skill.${s.id}.mistake.${x}`, x));
  if (versions.length) out.push(line(t('skill.versions'), [t('skill.correct'), ...versions.map((v) => `✗ ${v}`)].join('、')));
  if (s.sides) out.push(h('p', { class: 'muted' }, t('skill.sides')));
  if (s.needsReference) out.push(h('p', { class: 'muted' }, t('skill.needsReference')));
  if (!m) out.push(h('p', { class: 'muted' }, t('skill.planned')));
  return out;
}

/**
 * "Trick ▾" popover in the top bar: free flight plus every skill by level, numbered in the
 * suggested order. Planned skills are greyed out (details on hover) and cannot be picked.
 */
export function createSkillMenu(onPick: (m: ManeuverDef | null) => void): (current: ManeuverDef | null) => void {
  const menu = byId<HTMLDetailsElement>('skill-menu');
  const summary = h('summary');
  const detail = h('div', { class: 'skill-detail' }, h('p', { class: 'muted' }, t('skill.hint')));
  const show = (s: SkillEntry | null) => detail.replaceChildren(...(s ? details(s) : [h('p', { class: 'muted' }, t('skill.hint'))]));
  const pick = (m: ManeuverDef | null) => {
    menu.open = false;
    onPick(m);
  };
  const items = new Map<string, HTMLElement>();
  const item = (s: SkillEntry, n: number) => {
    const el = h('button', { class: `skill-item${s.maneuver ? '' : ' planned'}`, 'aria-disabled': String(!s.maneuver), title: s.maneuver ? '' : t('skill.planned'),
      onclick: () => s.maneuver && pick(s.maneuver) },
    h('span', { class: 'n' }, String(n)), h('span', { class: 'name' }, skillName(s)), h('span', { class: 'kind', title: t(`skill.kind.${s.kind}`) }, KIND_ICON[s.kind]));
    el.addEventListener('mouseenter', () => show(s));
    el.addEventListener('focus', () => show(s));
    items.set(s.id, el);
    return el;
  };
  const free = h('button', { class: 'skill-item', onclick: () => pick(null) }, h('span', { class: 'n' }), h('span', { class: 'name' }, t('phase.free')));
  free.addEventListener('mouseenter', () => show(null));
  const levels = LEVELS.map((level) => {
    const list = skillsOf(level);
    const built = list.filter((s) => s.maneuver).length;
    return h('div', { class: 'skill-level' },
      h('div', { class: 'skill-level-head' }, `${level} ${t(`skill.level.${level}`)}`, h('span', { class: 'muted' }, `${built}/${list.length}`)),
      ...list.map((s, i) => item(s, i + 1)));
  });
  menu.append(summary, h('div', { class: 'menu-body skill-body' }, h('div', { class: 'skill-list' }, free, ...levels), detail));
  document.addEventListener('pointerdown', (e) => menu.open && !menu.contains(e.target as Node) && (menu.open = false));

  return (current) => {
    const s = current ? SKILLS.find((x) => x.maneuver?.id === current.id) : null;
    setText(summary, `${t('top.maneuver')}：${s ? `${s.level}-${skillsOf(s.level).indexOf(s) + 1} ${skillName(s)}` : t('phase.free')} ▾`);
    free.classList.toggle('on', !current);
    for (const [id, el] of items) el.classList.toggle('on', id === s?.id);
  };
}

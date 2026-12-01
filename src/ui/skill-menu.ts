import { t, tOr } from '../i18n/i18n';
import { LEVELS, SKILLS, skillsOf, type SkillEntry, type SkillKind } from '../maneuvers/catalog';
import { maneuverDescription, maneuverName, mistakeName } from '../maneuvers/text';
import type { ManeuverDef } from '../maneuvers/types';
import { byId, h, setText } from './dom';
import { progressKeyOf, type Progress } from '../app/progress';
import { sideName } from '../drills/text';
import type { DrillSide } from '../drills/types';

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
  if (!m && !s.drill) out.push(h('p', { class: 'muted' }, t('skill.planned')));
  return out;
}

/**
 * "Trick ▾" popover in the top bar: free flight plus every skill by level, numbered in the
 * suggested order. Planned skills are greyed out (details on hover) and cannot be picked.
 */
export interface SkillPick { maneuver: ManeuverDef | null; drill: string | null }

/** "Angle ✓ · Acro 3/5" (left/right shown separately for sided drills); empty when never practised. */
function progressSummary(s: SkillEntry, progress: Progress): string {
  const sides = s.drill?.sides ?? [''];
  const parts = (['angle', 'acro'] as const).map((mode) => {
    const each = sides.map((side) => {
      const p = progress.get(progressKeyOf(s.id, side, mode));
      if (!p) return null;
      const last = p.recent.slice(-5);
      return `${side ? sideName(side as DrillSide) : ''}${p.passed ? '✓' : `${last.filter(Boolean).length}/${last.length}`}`;
    });
    return each.some((x) => x !== null) ? `${mode === 'angle' ? 'Angle' : 'Acro'} ${each.map((x) => x ?? '—').join(' ')}` : null;
  });
  return parts.filter(Boolean).join(' · ');
}

export function createSkillMenu(onPick: (p: SkillPick) => void, progress: Progress): (current: SkillPick) => void {
  const menu = byId<HTMLDetailsElement>('skill-menu');
  const summary = h('summary');
  const detail = h('div', { class: 'skill-detail' }, h('p', { class: 'muted' }, t('skill.hint')));
  const show = (s: SkillEntry | null) => detail.replaceChildren(...(s ? details(s) : [h('p', { class: 'muted' }, t('skill.hint'))]));
  const pick = (p: SkillPick) => {
    menu.open = false;
    onPick(p);
  };
  const items = new Map<string, HTMLElement>();
  const item = (s: SkillEntry, n: number) => {
    const flyable = !!(s.maneuver || s.drill);
    const el = h('button', { class: `skill-item${flyable ? '' : ' planned'}`, 'aria-disabled': String(!flyable), title: flyable ? '' : t('skill.planned'),
      onclick: () => flyable && pick({ maneuver: s.maneuver, drill: s.drill?.id ?? null }) },
    h('span', { class: 'n' }, String(n)), h('span', { class: 'name' }, skillName(s), h('span', { class: 'progress' })), h('span', { class: 'kind', title: t(`skill.kind.${s.kind}`) }, KIND_ICON[s.kind]));
    el.addEventListener('mouseenter', () => show(s));
    el.addEventListener('focus', () => show(s));
    items.set(s.id, el);
    return el;
  };
  const free = h('button', { class: 'skill-item', onclick: () => pick({ maneuver: null, drill: null }) }, h('span', { class: 'n' }), h('span', { class: 'name' }, t('phase.free')));
  free.addEventListener('mouseenter', () => show(null));
  const levels = LEVELS.map((level) => {
    const list = skillsOf(level);
    const built = list.filter((s) => s.maneuver || s.drill).length;
    return h('div', { class: 'skill-level' },
      h('div', { class: 'skill-level-head' }, `${level} ${t(`skill.level.${level}`)}`, h('span', { class: 'muted' }, `${built}/${list.length}`)),
      ...list.map((s, i) => item(s, i + 1)));
  });
  menu.append(summary, h('div', { class: 'menu-body skill-body' }, h('div', { class: 'skill-list' }, free, ...levels), detail));
  document.addEventListener('pointerdown', (e) => menu.open && !menu.contains(e.target as Node) && (menu.open = false));
  menu.addEventListener('toggle', () => { // progress changes between openings
    if (!menu.open) return;
    for (const s of SKILLS) {
      const el = items.get(s.id)?.querySelector('.progress');
      if (el) setText(el as HTMLElement, progressSummary(s, progress));
    }
  });

  return (current) => {
    const s = SKILLS.find((x) => (current.maneuver && x.maneuver?.id === current.maneuver.id) || (current.drill && x.drill?.id === current.drill)) ?? null;
    setText(summary, `${t('top.maneuver')}：${s ? `${s.level}-${skillsOf(s.level).indexOf(s) + 1} ${skillName(s)}` : t('phase.free')} ▾`);
    free.classList.toggle('on', !s);
    for (const [id, el] of items) el.classList.toggle('on', id === s?.id);
  };
}

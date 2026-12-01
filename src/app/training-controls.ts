import { t } from '../i18n/i18n';
import { byId, h, isTyping } from '../ui/dom';
import { modeLabel, type TrainingMode } from '../training/attempt-log';
import { createSkillMenu } from '../ui/skill-menu';
import type { Progress } from '../training/progress';
import { sideOf, skillById } from '../skills/catalog';
import { sideName } from '../drills/text';
import type { Skill } from '../skills/types';

export interface TrainingChoice {
  skill: Skill | null; // null = free flight
  mode: TrainingMode;
  mistake: string | null; // demo mode: which mistake to show (null = the correct move)
  side: string | null; // for skills with sides
}

const MODES: readonly TrainingMode[] = ['demo', 'segment', 'practice'];

/**
 * Topbar skill menu, mode, version and side pickers, keys 1–3, and bookmarks
 * (?skill=…, or the older ?maneuver= / ?drill=, &mode=&mistake=&side=). Everything offered comes from the skill.
 */
export function createTrainingControls(onChange: (c: TrainingChoice) => void, progress: Progress): TrainingChoice {
  const modeSel = byId<HTMLSelectElement>('mode-select');
  const modeWrap = byId('mode-wrap');
  const mistakeSel = byId<HTMLSelectElement>('mistake-select');
  const mistakeWrap = byId('mistake-wrap');
  const sideSel = byId<HTMLSelectElement>('side-select');
  const sideWrap = byId('side-wrap');
  modeSel.append(...MODES.map((m, i) => h('option', { value: m }, `${i + 1} ${modeLabel(m)}`)));
  const params = new URLSearchParams(location.search);
  const choice: TrainingChoice = {
    skill: skillById(params.get('skill') ?? params.get('drill') ?? params.get('maneuver')),
    mode: MODES.find((m) => m === params.get('mode')) ?? 'demo',
    mistake: params.get('mistake'),
    side: params.get('side'),
  };
  const sync = () => {
    const skill = choice.skill;
    skillMenu(choice);
    if (skill && !skill.modes.includes(choice.mode)) choice.mode = 'practice'; // e.g. drills have no segments
    modeSel.value = choice.mode;
    modeWrap.hidden = !skill;
    for (const o of modeSel.options) o.disabled = !!skill && !skill.modes.includes(o.value as TrainingMode);
    const mistakes = skill?.mistakes() ?? [];
    if (!mistakes.some((x) => x.id === choice.mistake)) choice.mistake = null;
    mistakeSel.replaceChildren(h('option', { value: '' }, t('mistake.correct')), ...mistakes.map((x) => h('option', { value: x.id }, `✗ ${x.name}`)));
    mistakeSel.value = choice.mistake ?? '';
    mistakeWrap.hidden = !mistakes.length || choice.mode !== 'demo';
    choice.side = skill ? sideOf(skill, choice.side) : null;
    sideSel.replaceChildren(...(skill?.sides ?? []).map((s) => h('option', { value: s }, sideName(s))));
    sideSel.value = choice.side ?? '';
    sideWrap.hidden = !skill?.sides;
  };
  const skillMenu = createSkillMenu((p) => set(p), progress);
  const set = (c: Partial<TrainingChoice>) => {
    Object.assign(choice, c);
    sync();
    onChange({ ...choice });
  };
  modeSel.addEventListener('change', () => set({ mode: modeSel.value as TrainingMode }));
  mistakeSel.addEventListener('change', () => set({ mistake: mistakeSel.value || null }));
  sideSel.addEventListener('change', () => set({ side: sideSel.value }));
  window.addEventListener('keydown', (e) => {
    const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    if (n >= 0 && choice.skill && !isTyping(e) && !e.repeat) set({ mode: MODES[n]! }); // a mode the skill lacks becomes practice
  });
  sync();
  return { ...choice };
}

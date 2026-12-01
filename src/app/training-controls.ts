import { t } from '../i18n/i18n';
import { MANEUVERS } from '../maneuvers/backflip';
import type { ManeuverDef } from '../maneuvers/types';
import { byId, h } from '../ui/dom';
import { modeLabel, type TrainingMode } from './attempts';
import { mistakeName } from '../maneuvers/text';
import { createSkillMenu } from '../ui/skill-menu';
import type { Progress } from './progress';
import { drillById, sideFor } from '../drills/drills';
import { DRILL_MISTAKES, drillMistake } from '../drills/drill-demo';
import { sideName } from '../drills/text';
import { isTyping } from './view-controls';

export interface TrainingChoice {
  maneuver: ManeuverDef | null;
  mode: TrainingMode;
  mistake: string | null; // demo mode: which mistake to show (null = the correct move)
  drill: string | null; // a Level 1 drill instead of a maneuver
  side: string | null; // the drill's side
}

const MODES: readonly TrainingMode[] = ['demo', 'segment', 'practice'];

/** Topbar skill menu, mode and (demo) version pickers, keys 1–3, and ?maneuver=backflip&mode=demo&mistake=… for bookmarks. */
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
    maneuver: MANEUVERS.find((m) => m.id === params.get('maneuver')) ?? null,
    mode: MODES.find((m) => m === params.get('mode')) ?? 'demo',
    mistake: params.get('mistake'),
    drill: drillById(params.get('drill'))?.id ?? null,
    side: params.get('side'),
  };
  if (choice.drill) choice.maneuver = null;
  const sync = () => {
    skillMenu(choice);
    modeSel.value = choice.mode;
    modeWrap.hidden = !choice.maneuver;
    const drill = drillById(choice.drill);
    const mistakes = choice.maneuver?.mistakes ?? (drill ? (DRILL_MISTAKES[drill.id] ?? []).map((id) => drillMistake(drill.id, id)!) : []);
    if (!mistakes.some((x) => x.id === choice.mistake)) choice.mistake = null;
    mistakeSel.replaceChildren(h('option', { value: '' }, t('mistake.correct')),
      ...mistakes.map((x) => h('option', { value: x.id }, `✗ ${choice.maneuver ? mistakeName(choice.maneuver, x) : x.name}`)));
    mistakeSel.value = choice.mistake ?? '';
    mistakeWrap.hidden = !mistakes.length || choice.mode !== 'demo';
    if (drill && choice.mode === 'segment') choice.mode = 'practice'; // drills have no segments
    modeWrap.hidden = !choice.maneuver && !drill;
    for (const o of modeSel.options) o.disabled = !!drill && o.value === 'segment';
    choice.side = drill ? sideFor(drill, choice.side) : null;
    sideSel.replaceChildren(...(drill?.sides ?? []).map((s) => h('option', { value: s }, sideName(s))));
    sideSel.value = choice.side ?? '';
    sideWrap.hidden = !drill?.sides;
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
    if (n >= 0 && (choice.maneuver || choice.drill) && !isTyping(e) && !e.repeat) set({ mode: MODES[n]! }); // a drill turns 2 into practice
  });
  sync();
  return { ...choice };
}

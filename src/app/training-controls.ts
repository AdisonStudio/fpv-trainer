import { t } from '../i18n/i18n';
import { MANEUVERS } from '../maneuvers/backflip';
import type { ManeuverDef } from '../maneuvers/types';
import { byId, h } from '../ui/dom';
import { modeLabel, type TrainingMode } from './attempts';
import { maneuverName, mistakeName } from '../maneuvers/text';
import { isTyping } from './view-controls';

export interface TrainingChoice {
  maneuver: ManeuverDef | null;
  mode: TrainingMode;
  mistake: string | null; // demo mode: which mistake to show (null = the correct move)
}

const MODES: readonly TrainingMode[] = ['demo', 'segment', 'practice'];

/** Topbar maneuver, mode and (demo) version pickers, keys 1–3, and ?maneuver=backflip&mode=demo&mistake=… for bookmarks. */
export function createTrainingControls(onChange: (c: TrainingChoice) => void): TrainingChoice {
  const maneuverSel = byId<HTMLSelectElement>('maneuver-select');
  const modeSel = byId<HTMLSelectElement>('mode-select');
  const modeWrap = byId('mode-wrap');
  const mistakeSel = byId<HTMLSelectElement>('mistake-select');
  const mistakeWrap = byId('mistake-wrap');
  maneuverSel.append(h('option', { value: '' }, t('phase.free')), ...MANEUVERS.map((m) => h('option', { value: m.id }, maneuverName(m))));
  modeSel.append(...MODES.map((m, i) => h('option', { value: m }, `${i + 1} ${modeLabel(m)}`)));
  const params = new URLSearchParams(location.search);
  const choice: TrainingChoice = {
    maneuver: MANEUVERS.find((m) => m.id === params.get('maneuver')) ?? null,
    mode: MODES.find((m) => m === params.get('mode')) ?? 'demo',
    mistake: params.get('mistake'),
  };
  const sync = () => {
    maneuverSel.value = choice.maneuver?.id ?? '';
    modeSel.value = choice.mode;
    modeWrap.hidden = !choice.maneuver;
    const mistakes = choice.maneuver?.mistakes ?? [];
    if (!mistakes.some((x) => x.id === choice.mistake)) choice.mistake = null;
    mistakeSel.replaceChildren(h('option', { value: '' }, t('mistake.correct')),
      ...mistakes.map((x) => h('option', { value: x.id }, `✗ ${mistakeName(choice.maneuver!, x)}`)));
    mistakeSel.value = choice.mistake ?? '';
    mistakeWrap.hidden = !mistakes.length || choice.mode !== 'demo';
  };
  const set = (c: Partial<TrainingChoice>) => {
    Object.assign(choice, c);
    sync();
    onChange({ ...choice });
  };
  maneuverSel.addEventListener('change', () => set({ maneuver: MANEUVERS.find((m) => m.id === maneuverSel.value) ?? null }));
  modeSel.addEventListener('change', () => set({ mode: modeSel.value as TrainingMode }));
  mistakeSel.addEventListener('change', () => set({ mistake: mistakeSel.value || null }));
  window.addEventListener('keydown', (e) => {
    const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    if (n >= 0 && choice.maneuver && !isTyping(e) && !e.repeat) set({ mode: MODES[n]! });
  });
  sync();
  return { ...choice };
}

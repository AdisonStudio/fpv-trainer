import { t } from '../i18n/i18n';
import { MANEUVERS } from '../maneuvers/backflip';
import type { ManeuverDef } from '../maneuvers/types';
import { byId, h } from '../ui/dom';
import { modeLabel, type TrainingMode } from './attempts';
import { maneuverName } from '../maneuvers/text';
import { isTyping } from './view-controls';

export interface TrainingChoice {
  maneuver: ManeuverDef | null;
  mode: TrainingMode;
}

const MODES: readonly TrainingMode[] = ['demo', 'segment', 'practice'];

/** Topbar maneuver + mode pickers, keys 1–3, and ?maneuver=backflip&mode=demo for bookmarks. */
export function createTrainingControls(onChange: (c: TrainingChoice) => void): TrainingChoice {
  const maneuverSel = byId<HTMLSelectElement>('maneuver-select');
  const modeSel = byId<HTMLSelectElement>('mode-select');
  const modeWrap = byId('mode-wrap');
  maneuverSel.append(h('option', { value: '' }, t('phase.free')), ...MANEUVERS.map((m) => h('option', { value: m.id }, maneuverName(m))));
  modeSel.append(...MODES.map((m, i) => h('option', { value: m }, `${i + 1} ${modeLabel(m)}`)));
  const params = new URLSearchParams(location.search);
  const choice: TrainingChoice = {
    maneuver: MANEUVERS.find((m) => m.id === params.get('maneuver')) ?? null,
    mode: MODES.find((m) => m === params.get('mode')) ?? 'demo',
  };
  const sync = () => {
    maneuverSel.value = choice.maneuver?.id ?? '';
    modeSel.value = choice.mode;
    modeWrap.hidden = !choice.maneuver;
  };
  const set = (c: Partial<TrainingChoice>) => {
    Object.assign(choice, c);
    sync();
    onChange({ ...choice });
  };
  maneuverSel.addEventListener('change', () => set({ maneuver: MANEUVERS.find((m) => m.id === maneuverSel.value) ?? null }));
  modeSel.addEventListener('change', () => set({ mode: modeSel.value as TrainingMode }));
  window.addEventListener('keydown', (e) => {
    const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    if (n >= 0 && choice.maneuver && !isTyping(e) && !e.repeat) set({ mode: MODES[n]! });
  });
  sync();
  return { ...choice };
}

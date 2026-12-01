import { t, type UiKey } from '../i18n/i18n';
import { mistakeHint, mistakeName, phaseText } from '../maneuvers/text';
import type { TrackerView } from '../maneuvers/tracker';
import { PHASE_IDS, type ManeuverDef, type MistakeDef, type PhaseId } from '../maneuvers/types';
import { byId, h, setText } from './dom';
import type { DrillRun } from '../drills/drill-run';
import type { DrillResult } from '../drills/types';
import { drillLabel } from '../drills/text';
import { tOr } from '../i18n/i18n';

export interface PhaseOptions {
  segment: PhaseId;
  startAltitude: number;
  punchThrottle: number;
  passStreak: number;
}

export interface PhasePanelState {
  maneuver: ManeuverDef | null;
  mode: 'demo' | 'segment' | 'practice';
  tracker: TrackerView | null; // live or replay-derived
  held: boolean;
  armed: boolean;
  releaseAt: number; // throttle that releases the craft
  replaying: boolean;
  flightMode: 'acro' | 'angle' | 'horizon';
  options: PhaseOptions;
  mistake: MistakeDef | null; // a mistake demo: its phase card says what goes wrong
  drill: { run: DrillRun; result: DrillResult | null } | null; // a Level 1 drill (maneuver is null)
}

const STATUS_HINT: Partial<Record<string, UiKey>> = {
  Ready: 'phase.ready',
  Flying: 'phase.flying',
  Recovering: 'phase.recovering',
  Completed: 'phase.completed',
  Failed: 'phase.failed',
};

/** Phase indicator: status, four phase cards with stick hints, and mode options (spec 階段指示). */
export function createPhasePanel(onOptions: (o: Partial<PhaseOptions>) => void): (s: PhasePanelState) => void {
  const root = byId('phase-panel');
  const statusName = h('b');
  const statusHint = h('span', { class: 'muted' });
  const cards = h('div', { class: 'cards' });
  const segment = h('select', { onchange: () => onOptions({ segment: segment.value as PhaseId }) });
  const alt = h('input', { type: 'number', min: 3, max: 14, step: 0.5 });
  alt.addEventListener('change', () => onOptions({ startAltitude: Number(alt.value) }));
  const punch = h('input', { type: 'number', min: 0.4, max: 1, step: 0.05 });
  punch.addEventListener('change', () => onOptions({ punchThrottle: Number(punch.value) }));
  const streak = h('input', { type: 'number', min: 1, max: 10, step: 1 });
  streak.addEventListener('change', () => onOptions({ passStreak: Math.max(1, Math.min(10, Math.round(Number(streak.value)))) }));
  const rows = {
    segment: [h('span', {}, t('phase.from')), segment],
    alt: [h('span', {}, t('phase.alt')), alt],
    punch: [h('span', {}, t('phase.punch')), punch],
    streak: [h('span', {}, t('phase.streak')), streak],
  };
  const opts = h('div', { class: 'opts' }, ...Object.values(rows).flat());
  root.append(h('div', { class: 'status' }, h('h2', {}, t('phase.title')), statusName, statusHint), cards, opts);
  let built: ManeuverDef | null | undefined;
  let builtMistake: MistakeDef | null = null;
  let builtDrill: DrillRun | null = null;

  return (s) => {
    if (built !== s.maneuver || builtMistake !== s.mistake || builtDrill !== (s.drill?.run ?? null)) {
      built = s.maneuver;
      builtMistake = s.mistake;
      builtDrill = s.drill?.run ?? null;
      const m = s.maneuver!; // only dereferenced when there is a maneuver
      const wrong = (p: PhaseId) => (s.mistake?.phase === p ? [h('div', { class: 'mistake' }, `✗ ${mistakeHint(m, s.mistake)}`)] : []);
      cards.replaceChildren(...(s.maneuver?.phases ?? []).map((p) => h('div', { class: 'card', 'data-phase': p.id },
        h('b', {}, phaseText(m, p, 'name')), h('div', {}, phaseText(m, p, 'goal')), h('div', {}, t('phase.left', { v: phaseText(m, p, 'left') })), h('div', {}, t('phase.right', { v: phaseText(m, p, 'right') })), ...wrong(p.id))));
      if (!s.maneuver) cards.replaceChildren(s.drill ? drillCard(s.drill.run, s.mistake) : h('div', { class: 'card free' }, h('b', {}, t('phase.free')), h('div', {}, t('phase.freeGoal')), h('div', {}, t('phase.freeNote'))));
      segment.replaceChildren(...(s.maneuver?.phases ?? []).map((p) => h('option', { value: p.id }, p.id === 'prep' ? t('phase.whole') : phaseText(m, p, 'name'))));
    }
    const tr = s.tracker;
    const curIdx = tr ? PHASE_IDS.indexOf(tr.phase) : -1;
    for (const card of cards.children) {
      const idx = PHASE_IDS.indexOf((card as HTMLElement).dataset.phase as PhaseId);
      if (idx < 0) continue;
      card.classList.toggle('cur', idx === curIdx && !tr?.finished);
      card.classList.toggle('done', idx < curIdx || (!!tr?.finished && tr.status === 'Completed'));
    }
    const r = s.drill?.result;
    const status = s.drill ? t(r?.done ? (r.success ? 'drill.passed' : 'drill.failed') : 'drill.running') : !s.maneuver ? t('phase.free') : tr?.status ?? 'Ready';
    setText(statusName, s.replaying ? t('phase.replay', { status }) : status);
    const hintKey = s.maneuver ? STATUS_HINT[status] : undefined;
    let hint = hintKey ? t(hintKey) : '';
    if (s.drill) hint = r?.done ? t('drill.retry') : r?.step ?? '';
    if ((s.maneuver || s.drill) && s.held && s.armed) hint = t('phase.release', { p: (s.releaseAt * 100).toFixed(0) });
    if ((s.maneuver || s.drill) && s.mode === 'demo' && !r?.done) hint = s.mistake ? t('phase.mistakeDemo', { name: s.maneuver ? mistakeName(s.maneuver, s.mistake) : s.mistake.name }) : t('phase.demo');
    if (tr?.failReason) hint = t('phase.failHint', { reason: tr.failReason });
    if (s.maneuver && s.mode !== 'demo' && !s.replaying && s.flightMode === 'angle') hint = t('phase.angle');
    setText(statusHint, hint);
    const show = (row: HTMLElement[], on: boolean) => row.forEach((el) => (el.hidden = !on));
    show(rows.segment, !!s.maneuver && s.mode === 'segment');
    show(rows.alt, !!s.maneuver);
    show(rows.punch, !!s.maneuver && s.mode === 'demo');
    show(rows.streak, !!s.maneuver && s.mode === 'practice');
    if (document.activeElement !== streak) streak.value = String(s.options.passStreak);
    if (document.activeElement !== segment) segment.value = s.options.segment;
    if (document.activeElement !== alt) alt.value = String(s.options.startAltitude);
    if (document.activeElement !== punch) punch.value = String(s.options.punchThrottle);
  };
}

/** The drill as one card: name, what to do, and what counts as success (targets are [GUESS]). */
function drillCard(run: DrillRun, mistake: MistakeDef | null): HTMLElement {
  const id = run.def.id;
  return h('div', { class: 'card free' }, h('b', {}, drillLabel(run.choice)), h('div', {}, tOr(`skill.${id}.desc`, '')),
    h('div', {}, `${t('skill.success')}：${tOr(`skill.${id}.success`, '')}`), ...(mistake ? [h('div', { class: 'mistake' }, `✗ ${mistake.name}`)] : []));
}

import { lossLabel } from '../analysis/altitude-loss';
import { hoverStick } from '../fc/command';
import { atLeast, atMost } from '../drills/geometry';
import type { Check } from '../drills/types';
import { t } from '../i18n/i18n';
import { maneuverStart } from '../maneuvers/demo';
import { evaluate, type Evaluation } from '../maneuvers/evaluate';
import { DemoRuns, effectiveManeuver, segmentStart } from '../maneuvers/setup';
import { maneuverName, mistakeName, phaseText } from '../maneuvers/text';
import { ManeuverTracker, type TrackerView } from '../maneuvers/tracker';
import type { ManeuverDef, PhaseId } from '../maneuvers/types';
import type { HasPhases, HasSegments, Insight, Level, Skill, SkillKind, SkillResult, SkillRun } from './types';

const demos = new DemoRuns(); // shared: each demo is a full closed-loop flight

/** The evaluation as checks with targets (the values the metrics row has always shown). */
function checksOf(def: ManeuverDef, e: Evaluation): Check[] {
  const m = e.metrics;
  const th = def.thresholds;
  const checks = [
    atLeast('rotation', m.totalRotationDeg, def.doneDeg, '°'),
    atMost('maxLoss', m.maxLoss, th.maxLossM, 'm'),
    atMost('offAxis', Math.max(m.offAxisDeg.roll, m.offAxisDeg.yaw), th.offAxisDeg, '°'),
  ];
  if (m.releaseAngleDeg !== null) checks.push(atMost('release', m.releaseAngleDeg, th.releaseLateDeg, '°', `≤ ${th.releaseLateDeg}°`));
  if (m.rotationDoneT !== null) checks.push(atMost('recovery', m.recoveryTimeMs ?? Number.POSITIVE_INFINITY, th.recoveryMs, 'ms', `≤ ${th.recoveryMs} ms`));
  return checks;
}

const insightsOf = (e: Evaluation): Insight[] => (e.loss.main
  ? [{ id: 'loss', text: t('met.cause', { cause: lossLabel(e.loss.main), g: e.loss.split.gravity.toFixed(1), t: e.loss.split.thrust.toFixed(1) }) }]
  : []);

/**
 * A data-defined maneuver (rotation tracking, phases, scripted flip demo) as a skill. Practice
 * starts held mid-air at the maneuver's start; segments start where the demo enters a phase.
 */
export function maneuverSkill(base: ManeuverDef, level: Level, kind: SkillKind): Skill {
  return {
    id: base.id,
    level,
    kind,
    name: () => maneuverName(base),
    modes: ['demo', 'segment', 'practice'],
    sides: null,
    suitability: 'full',
    mistakes: () => (base.mistakes ?? []).map((m) => ({ id: m.id, name: mistakeName(base, m), fails: m.fails !== false })),
    configure(ctx): SkillRun & HasPhases & HasSegments {
      const def = effectiveManeuver({
        maneuver: base, startAltitude: ctx.startAltitude ?? base.start.altitude,
        demo: ctx.punchThrottle === undefined ? null : { ...base.demo, punchThrottle: ctx.punchThrottle },
      })!;
      const config = { drone: ctx.drone, arena: ctx.arena, fc: ctx.fc };
      const hover = hoverStick(ctx.fc, ctx.drone);
      const demo = (mistake: string | null) => demos.get(def, config, def.mistakes?.find((m) => m.id === mistake) ?? null);
      return {
        start: { state: maneuverStart(def, config), held: true, releaseThrottle: hover },
        judge(samples): SkillResult {
          if (!samples.length) return { done: false, success: false, phase: null, checks: [], flags: [], insights: [], step: null };
          const tracker = new ManeuverTracker(def, hover);
          let view: TrackerView = tracker.view;
          for (const s of samples) view = tracker.feed(s, false, true);
          const e = evaluate(def, samples, view.status === 'Completed', ctx.drone, ctx.arena);
          return { done: view.finished, success: view.finished && e.passed, phase: view.phase, checks: checksOf(def, e), flags: e.flags, insights: insightsOf(e), step: null };
        },
        demo,
        phases: def.phases.map((p) => ({ id: p.id, name: phaseText(def, p, 'name'), goal: phaseText(def, p, 'goal'), left: phaseText(def, p, 'left'), right: phaseText(def, p, 'right') })),
        segmentStart(phase) {
          const s = segmentStart(def, hover, demo(null), phase as PhaseId);
          return { state: s.start, held: true, releaseThrottle: s.releaseThrottle, demoOffset: s.demoOffset };
        },
      };
    },
  };
}

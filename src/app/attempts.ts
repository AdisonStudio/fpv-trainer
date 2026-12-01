import { t } from '../i18n/i18n';
import { analyzeAltitudeLoss, withNotableLoss, type LossReport } from '../analysis/altitude-loss';
import { computeMetrics, DEFAULT_RECOVERY, type Metrics } from '../analysis/metrics';
import type { DemoRun } from '../maneuvers/demo';
import { collisionRadiusM, type DroneSpec } from '../config/drone';
import { evaluate, flagText, statusText, type Evaluation } from '../maneuvers/evaluate';
import { maneuverName, mistakeName } from '../maneuvers/text';
import { drillLabel } from '../drills/text';
import { drillMistake } from '../drills/drill-demo';
import { DrillRun, type DrillChoice } from '../drills/drill-run';
import type { DrillResult } from '../drills/types';
import type { ManeuverDef, PhaseId } from '../maneuvers/types';
import { ceilingAt, type Arena } from '../physics/arena';
import { durationMs } from '../record/recording';
import type { Attempt, AttemptInput, TrainingMode } from '../training/attempt-types';

export type { Attempt, AttemptInput, TrainingMode } from '../training/attempt-types';

export const modeLabel = (m: TrainingMode): string => t(`mode.${m}` as const);
export const HISTORY_LIMIT = 20;

/** Keeps the last attempts (newest last, at most HISTORY_LIMIT); progress is counted elsewhere. */
export class AttemptLog {
  private list: Attempt[] = [];
  private nextId = 1;

  get all(): readonly Attempt[] {
    return this.list;
  }

  get last(): Attempt | null {
    return this.list[this.list.length - 1] ?? null;
  }

  add(a: AttemptInput, imported = false): Attempt {
    const samples = a.recording.samples;
    const evaluation = a.maneuver ? evaluate(a.maneuver, samples, a.completed, a.drone, a.arena) : null;
    const metrics = evaluation?.metrics ?? computeMetrics(samples, {
      startRateDps: 100, doneDeg: 350, radius: collisionRadiusM(a.drone), ceilingAt: (x, z) => ceilingAt(a.arena, x, z), recovery: DEFAULT_RECOVERY,
    });
    const from = metrics.rotationStartT ?? -Infinity;
    const to = metrics.recoveredT ?? Infinity;
    const window = samples.filter((s) => s.t >= from && s.t <= to);
    const loss = evaluation?.loss ?? withNotableLoss(analyzeAltitudeLoss(window.length > 1 ? window : samples, a.drone), metrics.maxLoss);
    const id = this.nextId++;
    const mistake = a.maneuver?.mistakes?.find((m) => m.id === a.mistake);
    const drillResult = a.drill ? DrillRun.of(a.drill, a.arena.start)?.evaluate(samples) ?? null : null;
    const what = (imported ? `${t('history.imported')} ` : '') + (a.maneuver ? `${maneuverName(a.maneuver)}・${a.mode ? modeLabel(a.mode) : ''}` : a.drill ? `${drillLabel(a.drill)}${a.mode ? `・${modeLabel(a.mode)}` : ''}${a.mistake ? `・✗ ${drillMistake(a.drill.id, a.mistake)?.name ?? a.mistake}` : ''}` : t('phase.free'))
      + (mistake && a.maneuver ? `・✗ ${mistakeName(a.maneuver, mistake)}` : '');
    const verdict = drillResult ? (drillResult.success ? '✓' : '✗') : evaluation ? `${statusText(evaluation.status)}${evaluation.flags.length ? ` (${evaluation.flags.map(flagText).join(', ')})` : ''}` : `${(durationMs(a.recording) / 1000).toFixed(0)} s`;
    const attempt: Attempt = { ...a, id, label: `#${id} ${what} ${verdict}`, evaluation, metrics, loss, imported, drillResult };
    this.list = [...this.list, attempt].slice(-HISTORY_LIMIT);
    return attempt;
  }
}

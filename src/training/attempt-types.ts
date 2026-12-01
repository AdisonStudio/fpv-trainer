import type { LossReport } from '../analysis/altitude-loss';
import type { Metrics } from '../analysis/metrics';
import type { DroneSpec } from '../config/drone';
import type { DrillChoice } from '../drills/drill-run';
import type { DrillResult } from '../drills/types';
import type { DemoRun } from '../maneuvers/demo';
import type { Evaluation } from '../maneuvers/evaluate';
import type { ManeuverDef, PhaseId } from '../maneuvers/types';
import type { Arena } from '../physics/arena';
import type { Recording } from '../record/recording';

/** Data of one recorded attempt (what the history, replay, progress and trajectory files read). */
export type TrainingMode = 'demo' | 'segment' | 'practice';

export interface Attempt {
  id: number;
  label: string;
  maneuver: ManeuverDef | null;
  mode: TrainingMode | null;
  segment: PhaseId | null; // segment practice starting phase
  recording: Recording;
  releasedT: number; // sim time the craft was released (attempt start)
  demoOffset: number | null; // demo time = sample time − releasedT + demoOffset
  evaluation: Evaluation | null; // maneuvers only
  metrics: Metrics; // free flight: auto-detected flip; maneuvers: same as evaluation.metrics
  loss: LossReport; // free flight: from the flip start (if any) to its recovery or the end
  demo: DemoRun | null; // imported attempts carry the demo sticks only (samples empty)
  arena: Arena;
  completed: boolean;
  drone: DroneSpec;
  imported: boolean; // loaded from a file: shown as such, never counts toward progress
  mistake?: string | null; // demo of a mistake (id in maneuver.mistakes)
  drill?: DrillChoice | null;
  drillResult: DrillResult | null; // recomputed from the recording, like the evaluation
}

export interface AttemptInput {
  maneuver: ManeuverDef | null;
  mode: TrainingMode | null;
  segment: PhaseId | null;
  recording: Recording;
  releasedT: number;
  demoOffset: number | null;
  demo: DemoRun | null;
  completed: boolean;
  drone: DroneSpec;
  arena: Arena;
  mistake?: string | null; // demo of a mistake (id in maneuver.mistakes)
  drill?: DrillChoice | null; // a Level 1 drill (maneuver is null)
}

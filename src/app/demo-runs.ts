import type { DemoRun } from '../maneuvers/demo';
import { indexAt } from '../record/recording';
import type { FlightSample } from '../sim/sample';

export { activeMistake, DemoRuns, effectiveManeuver, segmentStart } from '../maneuvers/setup';

/**
 * Time in a demo run matching sample time t: the run starts at release. A demo (`demoMode`) is
 * released at 0, so it lines up even while paused before ▶. Null when there is nothing to align to.
 */
export function demoTimeAt(t: number, releasedT: number | null, offset: number | null, demoMode: boolean): number | null {
  const released = releasedT ?? (demoMode ? 0 : null);
  return released !== null && offset !== null ? t - released + offset : null;
}

/** A demo run's path up to demo time `at`. */
export const pathUpTo = (run: DemoRun, at: number): readonly FlightSample[] => run.samples.slice(0, indexAt(run.samples, at) + 1);

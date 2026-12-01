import { t } from '../i18n/i18n';
import type { FcSettings } from '../fc/command';
import { generateDemo, type DemoRun } from '../maneuvers/demo';
import { ManeuverTracker } from '../maneuvers/tracker';
import type { ManeuverDef, MistakeDef, PhaseId } from '../maneuvers/types';
import { airborneAt, type DroneState } from '../physics/state';
import { indexAt } from '../record/recording';
import type { FlightSample } from '../sim/sample';
import type { SimConfig } from '../sim/flight-sim';

/** The active mistake of `def` for this mode (demo mode only), or null. */
export function activeMistake(def: ManeuverDef | null, mode: string, id: string | null): MistakeDef | null {
  return def && mode === 'demo' ? def.mistakes?.find((m) => m.id === id) ?? null : null;
}

/** Generated demo runs, cached by everything that changes them (each one is a full closed-loop flight). */
export class DemoRuns {
  private cache = new Map<string, DemoRun>();

  get(def: ManeuverDef, config: SimConfig & { fc: FcSettings }, mistake: MistakeDef | null = null): DemoRun {
    const params = { ...def.demo, ...mistake?.demo };
    const key = JSON.stringify([def.id, params, def.start, config.fc, config.arena.id]);
    let run = this.cache.get(key);
    if (!run) {
      if (this.cache.size > 8) this.cache.clear(); // settings changes make old runs useless
      run = generateDemo(def, params, config);
      this.cache.set(key, run);
    }
    return run;
  }
}

/** Segment practice: start mid-air where the demo enters `segment`, with its state and throttle. */
export function segmentStart(def: ManeuverDef, hover: number, run: DemoRun, segment: PhaseId):
  { start: DroneState; from: { phase: PhaseId; turned: number }; releaseThrottle: number; demoOffset: number } {
  const probe = new ManeuverTracker(def, hover);
  const at = run.samples.find((s) => probe.feed(s, false, true).phase === segment);
  if (!at) throw new Error(t('error.segmentStart'));
  return {
    start: airborneAt(at.state.pos, at.state.q, at.state.vel, at.state.omega),
    from: { phase: segment, turned: probe.view.turned }, releaseThrottle: at.input.throttle, demoOffset: at.t,
  };
}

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

/** The maneuver as configured: start altitude, demo parameters and pass streak from the options. */
export function effectiveManeuver(c: { maneuver: ManeuverDef | null; startAltitude: number; demo: ManeuverDef['demo'] | null; passStreak: number }): ManeuverDef | null {
  const m = c.maneuver;
  return m && { ...m, start: { ...m.start, altitude: c.startAltitude }, demo: c.demo ?? m.demo, passStreak: c.passStreak };
}

import { fromAxisAngle } from '../math/quat';
import { add, DEG, vec3, type Vec3 } from '../math/vec3';
import { airborneAt, type DroneState } from '../physics/state';
import type { FlightSample } from '../sim/sample';
import { drillById, sideFor } from './drills';
import { toPoint } from './geometry';
import type { DrillDef, DrillResult, DrillSide, Mark, Point } from './types';

/** Which drill and which way: what a session, an attempt and a trajectory file store. */
export interface DrillChoice {
  id: string;
  side: DrillSide;
}

/**
 * One drill flown from one arena's take-off point: the held start state, the course marks,
 * and the evaluation of the recorded samples (cached while the recording only grows).
 */
export class DrillRun {
  private cache: { first: FlightSample | undefined; n: number; result: DrillResult } | null = null;

  constructor(readonly def: DrillDef, readonly side: DrillSide, readonly origin: Vec3) {}

  /** Null when the id is unknown (e.g. an attempt from a newer version). */
  static of(choice: { id: string | null; side: string | null }, origin: Vec3): DrillRun | null {
    const def = drillById(choice.id);
    return def ? new DrillRun(def, sideFor(def, choice.side), origin) : null;
  }

  get choice(): DrillChoice {
    return { id: this.def.id, side: this.side };
  }

  startState(): DroneState {
    const s = this.def.start(this.side);
    return airborneAt(add(this.origin, s.pos), fromAxisAngle(vec3(0, 1, 0), -s.headingDeg * DEG));
  }

  private courseMarks: Mark[] | null = null;

  /** The course marks (the same array every call, so the view rebuilds only for a new course). */
  marks(): Mark[] {
    return (this.courseMarks ??= this.def.marks(this.side));
  }

  /** Evaluate the samples from release on. Points are converted once, as the recording grows. */
  evaluate(samples: readonly FlightSample[]): DrillResult {
    if (!samples.length) return { done: false, success: false, checks: [], step: null }; // not released yet
    const c = this.cache;
    if (c && c.first === samples[0] && c.n === samples.length) return c.result;
    if (!c || c.first !== samples[0] || samples.length < this.points.length) this.points = [];
    for (let i = this.points.length; i < samples.length; i++) this.points.push(toPoint(samples[i]!, this.origin));
    const result = this.def.evaluate(this.points, this.side);
    this.cache = { first: samples[0], n: samples.length, result };
    return result;
  }

  private points: Point[] = [];
}

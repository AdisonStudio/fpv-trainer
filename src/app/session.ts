import { t } from '../i18n/i18n';
import { collisionRadiusM, type DroneSpec } from '../config/drone';
import { hoverStick, type FcSettings } from '../fc/command';
import type { ControlFrame } from '../input/types';
import { demoFrameAt, maneuverStart, type DemoRun } from '../maneuvers/demo';
import { ManeuverTracker, type TrackerView } from '../maneuvers/tracker';
import type { DemoParams, ManeuverDef, MistakeDef, PhaseId } from '../maneuvers/types';
import type { Arena } from '../physics/arena';
import { Recorder } from '../record/recording';
import { FlightSim } from '../sim/flight-sim';
import { InputTimeline, NEUTRAL } from '../sim/input-timeline';
import type { FlightSample } from '../sim/sample';
import { AttemptLog, type Attempt, type TrainingMode } from './attempts';
import { restingAt } from '../physics/state';
import { DrillRun } from '../drills/drill-run';
import { drillDemo, drillMistake } from '../drills/drill-demo';
import { activeMistake, demoTimeAt, DemoRuns, effectiveManeuver, pathUpTo, segmentStart } from './demo-runs';

export interface SessionConfig {
  drone: DroneSpec;
  arena: Arena;
  fc: FcSettings;
  maneuver: ManeuverDef | null; // null = free flight
  mode: TrainingMode;
  segment: PhaseId; // segment mode: phase to start from ('prep' = whole maneuver)
  speed: number; // simulation speed in demo/segment modes (the timeline's speed, 0.1–2)
  startAltitude: number;
  passStreak: number; // clean practice runs in a row needed to pass
  demo: DemoParams | null; // overrides the maneuver's demo parameters
  mistake: string | null; // demo mode: fly this mistake, the correct demo alongside
  drill: string | null; // a Level 1 drill (free flight from its held start; maneuver must be null)
  side: string | null; // the drill's side (left/right/eight)
}

const KEEP_INPUT_MS = 5000;
const TAIL_MS = 600; // keep recording briefly after the attempt ends
const DRILL_RELEASE_TOL = 0.05; // hover ±5%, as for maneuvers

/** Simulation + maneuver tracking + recording for the live view. No DOM; the app feeds it. */
export class Session {
  private sim: FlightSim;
  private timeline = new InputTimeline();
  private recorder = new Recorder();
  private tracker: ManeuverTracker | null = null;
  private demoRun: DemoRun | null = null; // the correct demo (stick overlay, reference)
  private drillRun: DrillRun | null = null;
  private readonly demos = new DemoRuns();
  private releaseThrottle = 0;
  private releasedT: number | null = null;
  private demoOffset: number | null = null;
  private endT: number | null = null;
  private finished = false;
  private current: FlightSample;
  private lastArmed = false; // demo mode counts as armed
  private target = 0; // sim time we owe; keeps sub-step remainders so sim speed matches real time
  readonly log = new AttemptLog();
  /** Result of the attempt finished since the last reset (spec: reset clears the metrics). */
  result: Attempt | null = null;

  constructor(private cfg: SessionConfig) {
    this.sim = new FlightSim(cfg, (s) => this.onSample(s));
    this.current = this.sim.latest;
    this.reset();
  }

  get config(): SessionConfig { return this.cfg; }
  get latest(): FlightSample { return this.current; }
  get held(): boolean { return this.sim.held; }
  get trackerView(): TrackerView | null { return this.tracker?.view ?? null; }
  get recording(): readonly FlightSample[] { return this.recorder.view(); }
  /** Throttle stick that releases a held craft (hover, or the demo's throttle at a segment start). */
  get releaseAt(): number { return this.releaseThrottle; }
  get drill(): DrillRun | null { return this.drillRun; }
  /** A demo whose attempt is over: nothing more to show, so the simulation stops until a reset (R). */
  get demoOver(): boolean { return this.finished && this.cfg.mode === 'demo' && (this.cfg.maneuver !== null || this.drillRun !== null); }
  /** The mistake being demonstrated (demo mode only). */
  get mistake(): MistakeDef | null {
    if (this.drillRun) return this.cfg.mode === 'demo' ? drillMistake(this.drillRun.def.id, this.cfg.mistake) : null;
    return activeMistake(this.cfg.maneuver, this.cfg.mode, this.cfg.mistake);
  }

  private demoTime(t: number): number | null {
    return demoTimeAt(t, this.releasedT, this.demoOffset, this.cfg.mode === 'demo' && this.tracker !== null);
  }

  /** While a mistake plays: the correct demo's path up to sample time t, for comparison. */
  reference(t: number): readonly FlightSample[] | null {
    const at = this.demoTime(t);
    return this.mistake && this.demoRun && at !== null ? pathUpTo(this.demoRun, at) : null;
  }

  /** The correct demo's stick input matching sample time t (stick overlay), or null. */
  demoFrame(t: number): ControlFrame | null {
    const at = this.demoTime(t);
    return this.demoRun && at !== null ? demoFrameAt(this.demoRun, at) : null;
  }

  configure(change: Partial<SessionConfig>): void { this.cfg = { ...this.cfg, ...change }; this.reset(); }
  /** Demo/segment speed changes at once, without restarting the attempt. */
  setSpeed(speed: number): void { this.cfg = { ...this.cfg, speed }; }

  /** Rates/throttle apply immediately (no reset) for free flight. */
  setFc(fc: FcSettings): void {
    this.cfg = { ...this.cfg, fc };
    this.sim.setFc(fc);
  }

  /** Spec: reset clears trail, ghosts, metrics and progress; calibration is untouched. */
  reset(): void {
    this.finishAttempt();
    this.result = null;
    const c = this.cfg;
    const def = effectiveManeuver(this.cfg);
    this.timeline = new InputTimeline();
    this.target = 0;
    this.newRecording();
    this.demoOffset = this.tracker = this.demoRun = null;
    this.drillRun = def ? null : DrillRun.of({ id: c.drill, side: c.side }, c.arena.start);
    if (!def) { // free flight, or a drill: held mid-air at its start until hover throttle
      this.sim.reset(c, this.drillRun?.startState() ?? restingAt(c.arena.start, collisionRadiusM(c.drone)));
      this.sim.held = this.drillRun !== null;
      this.releaseThrottle = hoverStick(c.fc, c.drone);
      if (this.drillRun && c.mode === 'demo') { // the demo pilot flies it; a mistake plays its own run beside the correct one
        this.demoRun = drillDemo(this.drillRun, null, c);
        const played = this.mistake ? drillDemo(this.drillRun, this.mistake.id, c) : this.demoRun;
        this.sim.reset(c, this.drillRun.startState(), played.inputs[0]);
        this.sim.held = false;
        this.demoOffset = 0;
        this.timeline = new InputTimeline(played.inputs);
      }
      this.current = this.sim.latest;
      return;
    }
    const hover = hoverStick(c.fc, c.drone);
    this.demoRun = this.demos.get(def, c);
    const { start, from, releaseThrottle, demoOffset } = c.mode === 'segment' && c.segment !== 'prep'
      ? segmentStart(def, hover, this.demoRun, c.segment)
      : { start: maneuverStart(def, c), from: { phase: 'prep' as PhaseId, turned: 0 }, releaseThrottle: hover, demoOffset: 0 };
    this.releaseThrottle = releaseThrottle;
    this.demoOffset = demoOffset;
    const played = c.mode === 'demo' ? this.demos.get(def, c, this.mistake) : null; // a mistake plays its own run
    this.sim.reset(c, start, played?.inputs[0]); // paused before ▶, the sticks already show the demo's first input
    this.sim.held = c.mode !== 'demo';
    this.tracker = new ManeuverTracker(def, hover, from);
    if (played) this.timeline = new InputTimeline(played.inputs);
    this.current = this.sim.latest;
  }

  /**
   * Advance by real elapsed ms. `flight` is the gated stick frame (null = neutral, disarmed);
   * `polled` are the gated frames sampled during this interval, with `t` = real ms into it.
   */
  advance(realDtMs: number, flight: ControlFrame | null, armed: boolean, polled: readonly ControlFrame[] = []): void {
    const c = this.cfg;
    const trains = c.maneuver !== null || this.drillRun !== null;
    const demo = trains && c.mode === 'demo';
    const scale = trains && c.mode !== 'practice' ? c.speed : 1;
    const base = Math.max(this.target, this.sim.now);
    this.lastArmed = demo || armed;
    if (!demo) {
      const frame = { ...(flight ?? NEUTRAL), t: 0 }; // t = real ms into this interval
      if (this.sim.held && armed && Math.abs(frame.throttle - this.releaseThrottle) <= (this.cfg.maneuver?.thresholds.releaseThrottleTol ?? DRILL_RELEASE_TOL)) {
        this.sim.held = false;
      }
      const last = this.timeline.all().at(-1)?.t ?? 0;
      for (const f of polled.length ? polled : [frame]) this.timeline.push({ ...f, t: Math.max(last, base + f.t * scale) });
    }
    this.target = base + realDtMs * scale;
    this.sim.advanceTo(this.target, this.timeline);
    if (!demo) this.timeline.trimBefore(this.sim.now - KEEP_INPUT_MS);
    if (this.drillRun && this.releasedT !== null && this.endT === null && this.drillRun.evaluate(this.recorder.view()).done) this.endT = this.sim.now;
    if (this.endT !== null && this.sim.now - this.endT >= TAIL_MS) {
      this.finishAttempt();
      // Free flight: every takeoff→landing is its own attempt; after a crash wait for reset.
      if (!this.tracker && !this.drillRun && !this.current.state.crashed) this.newRecording(); // a drill waits for reset
    }
  }

  private newRecording(): void {
    this.recorder = new Recorder();
    this.releasedT = null;
    this.endT = null;
    this.finished = false;
  }

  private onSample(s: FlightSample): void {
    let phase = 'free';
    if (!this.tracker) {
      if (this.releasedT === null && !s.state.landed && !s.state.crashed && !this.sim.held) this.releasedT = s.t;
      if (this.releasedT !== null && this.endT === null && (s.state.landed || s.state.crashed)) this.endT = s.t;
    } else {
      const v = this.tracker.feed(s, this.sim.held, this.lastArmed);
      phase = v.finished ? (v.status === 'Completed' ? 'done' : 'failed') : this.sim.held ? 'held' : v.phase;
      if (v.releasedT !== null && this.releasedT === null) this.releasedT = v.releasedT;
      if (v.finished && this.endT === null) this.endT = s.t;
    }
    this.current = { ...s, phase };
    if (!this.finished && this.releasedT !== null) this.recorder.push(this.current);
  }

  private finishAttempt(): void {
    if (this.finished || this.releasedT === null || this.recorder.length < 2) return;
    this.finished = true;
    const c = this.cfg;
    const recording = this.recorder.recording();
    const airborne = recording.samples.some((s) => !s.state.landed);
    if (!c.maneuver && !airborne) return;
    if (c.maneuver && c.mode === 'demo' && !this.tracker?.view.finished) return; // a demo cut short teaches nothing
    this.result = this.log.add({
      maneuver: effectiveManeuver(this.cfg), mode: c.maneuver || this.drillRun ? c.mode : null, segment: c.maneuver && c.mode === 'segment' ? c.segment : null,
      recording, releasedT: this.releasedT, demoOffset: this.demoOffset, demo: this.demoRun,
      completed: this.tracker?.view.status === 'Completed', drone: c.drone, arena: c.arena, mistake: this.mistake?.id ?? null, drill: this.drillRun?.choice ?? null,
    });
  }
}

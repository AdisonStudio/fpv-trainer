import { t } from '../i18n/i18n';
import { collisionRadiusM, type DroneSpec } from '../config/drone';
import { hoverStick, type FcSettings } from '../fc/command';
import type { ControlFrame } from '../input/types';
import { demoFrameAt, generateDemo, maneuverStart, type DemoRun } from '../maneuvers/demo';
import { ManeuverTracker, type TrackerView } from '../maneuvers/tracker';
import type { DemoParams, ManeuverDef, PhaseId } from '../maneuvers/types';
import type { Arena } from '../physics/arena';
import { Recorder } from '../record/recording';
import { FlightSim } from '../sim/flight-sim';
import { InputTimeline, NEUTRAL } from '../sim/input-timeline';
import type { FlightSample } from '../sim/sample';
import { AttemptLog, type Attempt, type TrainingMode } from './attempts';
import { airborneAt, restingAt } from '../physics/state';

export interface SessionConfig {
  drone: DroneSpec;
  arena: Arena;
  fc: FcSettings;
  maneuver: ManeuverDef | null; // null = free flight
  mode: TrainingMode;
  segment: PhaseId; // segment mode: phase to start from ('prep' = whole maneuver)
  speed: number; // simulation speed in demo/segment modes (0.25–1)
  startAltitude: number;
  passStreak: number; // clean practice runs in a row needed to pass
  demo: DemoParams | null; // overrides the maneuver's demo parameters
}

const KEEP_INPUT_MS = 5000;
const TAIL_MS = 600; // keep recording briefly after the attempt ends

/** Simulation + maneuver tracking + recording for the live view. No DOM; the app feeds it. */
export class Session {
  private sim: FlightSim;
  private timeline = new InputTimeline();
  private recorder = new Recorder();
  private tracker: ManeuverTracker | null = null;
  private demoRun: DemoRun | null = null;
  private demoCache: { key: string; run: DemoRun } | null = null;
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

  /** The demo's stick input matching sample time t (for the stick overlay), or null. */
  demoFrame(t: number): ControlFrame | null {
    const { demoRun: run, releasedT: r, demoOffset: o } = this;
    return run && r !== null && o !== null ? demoFrameAt(run, t - r + o) : null;
  }

  configure(change: Partial<SessionConfig>): void {
    this.cfg = { ...this.cfg, ...change };
    this.reset();
  }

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
    const def = this.effectiveManeuver();
    this.timeline = new InputTimeline();
    this.target = 0;
    this.newRecording();
    this.demoOffset = this.tracker = this.demoRun = null;
    if (!def) {
      this.sim.reset(c, restingAt(c.arena.start, collisionRadiusM(c.drone)));
      this.sim.held = false;
      this.current = this.sim.latest;
      return;
    }
    const hover = hoverStick(c.fc, c.drone);
    this.demoRun = this.getDemo(def);
    let start = maneuverStart(def, c);
    let from: { phase: PhaseId; turned: number } = { phase: 'prep', turned: 0 };
    this.releaseThrottle = hover;
    this.demoOffset = 0;
    if (c.mode === 'segment' && c.segment !== 'prep') {
      const run = this.demoRun;
      const probe = new ManeuverTracker(def, hover);
      const at = run.samples.find((s) => probe.feed(s, false, true).phase === c.segment);
      if (!at) throw new Error(t('error.segmentStart'));
      start = airborneAt(at.state.pos, at.state.q, at.state.vel, at.state.omega);
      from = { phase: c.segment, turned: probe.view.turned };
      this.releaseThrottle = at.input.throttle;
      this.demoOffset = at.t;
    }
    this.sim.reset(c, start);
    this.sim.held = c.mode !== 'demo';
    this.tracker = new ManeuverTracker(def, hover, from);
    if (c.mode === 'demo') this.timeline = new InputTimeline(this.demoRun.inputs);
    this.current = this.sim.latest;
  }

  /**
   * Advance by real elapsed ms. `flight` is the gated stick frame (null = neutral, disarmed);
   * `polled` are the gated frames sampled during this interval, with `t` = real ms into it.
   */
  advance(realDtMs: number, flight: ControlFrame | null, armed: boolean, polled: readonly ControlFrame[] = []): void {
    const c = this.cfg;
    const demo = c.maneuver !== null && c.mode === 'demo';
    const scale = c.maneuver && c.mode !== 'practice' ? c.speed : 1;
    const base = Math.max(this.target, this.sim.now);
    this.lastArmed = demo || armed;
    if (!demo) {
      const frame = { ...(flight ?? NEUTRAL), t: 0 }; // t = real ms into this interval
      if (this.sim.held && armed && Math.abs(frame.throttle - this.releaseThrottle) <= (this.cfg.maneuver?.thresholds.releaseThrottleTol ?? 0)) {
        this.sim.held = false;
      }
      const last = this.timeline.all().at(-1)?.t ?? 0;
      for (const f of polled.length ? polled : [frame]) this.timeline.push({ ...f, t: Math.max(last, base + f.t * scale) });
    }
    this.target = base + realDtMs * scale;
    this.sim.advanceTo(this.target, this.timeline);
    if (!demo) this.timeline.trimBefore(this.sim.now - KEEP_INPUT_MS);
    if (this.endT !== null && this.sim.now - this.endT >= TAIL_MS) {
      this.finishAttempt();
      // Free flight: every takeoff→landing is its own attempt; after a crash wait for reset.
      if (!this.tracker && !this.current.state.crashed) this.newRecording();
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
      if (this.releasedT === null && !s.state.landed && !s.state.crashed) this.releasedT = s.t;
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
    const attempt = this.log.add({
      maneuver: this.effectiveManeuver(), mode: c.maneuver ? c.mode : null, segment: c.maneuver && c.mode === 'segment' ? c.segment : null,
      recording, releasedT: this.releasedT, demoOffset: this.demoOffset, demo: this.demoRun,
      completed: this.tracker?.view.status === 'Completed', drone: c.drone, arena: c.arena,
    });
    this.result = attempt;
  }

  private effectiveManeuver(): ManeuverDef | null {
    const m = this.cfg.maneuver;
    if (!m) return null;
    return { ...m, start: { ...m.start, altitude: this.cfg.startAltitude }, demo: this.cfg.demo ?? m.demo, passStreak: this.cfg.passStreak };
  }

  private getDemo(def: ManeuverDef): DemoRun {
    const key = JSON.stringify([def.id, def.demo, def.start, this.cfg.fc, this.cfg.arena.id]);
    if (this.demoCache?.key !== key) this.demoCache = { key, run: generateDemo(def, def.demo, this.cfg) };
    return this.demoCache.run;
  }
}

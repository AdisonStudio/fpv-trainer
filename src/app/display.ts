import { t } from '../i18n/i18n';
import type { LossReport } from '../analysis/altitude-loss';
import { ghostSamples, type Ghost } from '../analysis/ghosts';
import { demoFrameAt } from '../maneuvers/demo';
import type { TrackerView } from '../maneuvers/tracker';
import type { ManeuverDef, MistakeDef, PhaseId } from '../maneuvers/types';
import type { ControlFrame } from '../input/types';
import { Player } from '../record/player';
import { indexAt, type Recording } from '../record/recording';
import type { FlightSample } from '../sim/sample';
import type { Attempt } from './attempts';
import type { Session } from './session';
import { DrillRun } from '../drills/drill-run';
import { drillMistake } from '../drills/drill-demo';
import type { DrillResult } from '../drills/types';

/** What every panel shows this frame: one sample plus the recording around it. */
export interface Frame {
  sample: FlightSample;
  replaying: boolean;
  samples: readonly FlightSample[]; // whole recording on screen (timeline)
  upTo: readonly FlightSample[]; // trail up to the cursor
  cursorT: number;
  ended: boolean;
  ghosts: readonly Ghost[];
  loss: LossReport | null;
  tracker: TrackerView | null;
  attempt: Attempt | null; // for the metrics row
  rotation0: number;
  demo: ControlFrame | null; // the correct demo's sticks at this moment
  reference: readonly FlightSample[] | null; // a mistake demo: the correct demo's path so far
  mistake: MistakeDef | null;
  /** Who flew the sticks shown: the pilot, the demo, or a mistake demo (then `demo` is the correct one). */
  sticksBy: SticksBy;
  /** A Level 1 drill on screen: its course and its result so far (live) or final (replay). */
  drill: { run: DrillRun; result: DrillResult | null } | null;
  label: string;
}

export type SticksBy = 'pilot' | 'demo' | 'mistake';
const sticksBy = (demoMode: boolean, mistake: MistakeDef | null): SticksBy => (mistake ? 'mistake' : demoMode ? 'demo' : 'pilot');

const PHASES: readonly string[] = ['prep', 'entry', 'rotate', 'recover'];

/** Status for a recorded sample's phase tag (replay has no live tracker). */
function replayTracker(s: FlightSample): TrackerView | null {
  if (s.phase === 'free') return null;
  const phase = (PHASES.includes(s.phase) ? s.phase : s.phase === 'done' || s.phase === 'failed' ? 'recover' : 'prep') as PhaseId;
  const status = s.phase === 'done' ? 'Completed' : s.phase === 'failed' ? 'Failed' : phase === 'prep' ? 'Flying' : phase === 'recover' ? 'Recovering' : 'Maneuver Active';
  return { status, phase, turned: 0, releasedT: null, phaseStart: {}, failReason: null, finished: s.phase === 'done' || s.phase === 'failed' };
}

/** Live view or replay of a recording; seeking while live freezes the simulation and replays it. */
export class Display {
  private player: Player | null = null;
  private attempt: Attempt | null = null;
  private ghostCache: { rec: Recording; ghosts: Ghost[] } | null = null;
  trailClearedAt = -Infinity;

  /** `speed`: replay speed, kept across replays; `onSpeed` remembers a change. */
  constructor(private speed = 1, private readonly onSpeed: (s: number) => void = () => {}) {}

  /** The chosen replay speed (shown even while live). */
  get replaySpeed(): number {
    return this.speed;
  }

  setSpeed(s: number): void {
    this.speed = s;
    if (this.player) this.player.speed = s;
    this.onSpeed(s);
  }

  get replaying(): boolean {
    return this.player !== null;
  }

  get playback(): Player | null {
    return this.player;
  }

  get selected(): Attempt | null {
    return this.attempt;
  }

  replay(a: Attempt): void {
    this.attempt = a;
    this.player = new Player(a.recording);
    this.player.speed = this.speed; // a new replay keeps the chosen speed
    this.player.playing = true;
  }

  /** Scrub the attempt in progress: it is frozen as a recording for the replay. */
  seek(t: number, session: Session): void {
    if (!this.player) {
      const samples = [...session.recording];
      if (samples.length < 2) return;
      this.attempt = null;
      this.player = new Player({ samples, truncated: false });
      this.player.speed = this.speed;
    }
    this.player.playing = false;
    this.player.seek(t);
  }

  /** The replayed attempt's drill, built once per attempt. */
  private replayDrill(a: Attempt | null): Frame['drill'] {
    if (this.drillCache?.attempt !== a) this.drillCache = { attempt: a, run: a?.drill ? DrillRun.of(a.drill, a.arena.start) : null };
    const run = this.drillCache.run;
    return run && { run, result: a?.drillResult ?? null };
  }

  private drillCache: { attempt: Attempt | null; run: DrillRun | null } | null = null;

  live(): void {
    this.player = null;
    this.attempt = null;
  }

  tick(realDtMs: number): void {
    this.player?.tick(realDtMs);
  }

  frame(session: Session, maneuver: ManeuverDef | null): Frame {
    const g = (samples: readonly FlightSample[]) => ghostSamples(samples, maneuver?.ghostStepDeg ?? 45, maneuver?.startRateDps ?? 100, maneuver?.direction);
    if (!this.player) {
      const all = session.recording.filter((s) => s.t >= this.trailClearedAt);
      const sample = session.latest;
      return {
        sample, replaying: false, samples: all, upTo: all, cursorT: sample.t, ended: false, ghosts: g(all), loss: null,
        tracker: session.trackerView, attempt: session.result, rotation0: all[0]?.rotation.pitch ?? sample.rotation.pitch,
        demo: session.demoFrame(sample.t), reference: session.reference(sample.t), mistake: session.mistake, label: t('disp.live'),
        sticksBy: sticksBy((!!maneuver || !!session.drill) && session.config.mode === 'demo', session.mistake),
        drill: session.drill && { run: session.drill, result: session.drill.evaluate(session.recording) },
      };
    }
    const rec = this.player.recording;
    if (this.ghostCache?.rec !== rec) this.ghostCache = { rec, ghosts: g(rec.samples) };
    const sample = this.player.sample;
    const a = this.attempt;
    const at = a?.demo && a.demoOffset !== null ? sample.t - a.releasedT + a.demoOffset : null;
    const demo = at !== null ? demoFrameAt(a!.demo!, at) : null;
    const mistake = a?.maneuver?.mistakes?.find((m) => m.id === a.mistake) ?? (a?.drill ? drillMistake(a.drill.id, a.mistake ?? null) : null) ?? null;
    const ref = mistake && at !== null ? a!.demo!.samples : null; // imported attempts have no demo samples: empty
    const reference = ref?.length ? ref.slice(0, indexAt(ref, at!) + 1) : null;
    return {
      sample, replaying: true, samples: rec.samples, upTo: rec.samples.slice(0, indexAt(rec.samples, sample.t) + 1),
      cursorT: sample.t, ended: true, ghosts: this.ghostCache.ghosts.filter((x) => x.sample.t <= sample.t || !this.player!.playing),
      loss: a?.loss ?? null, tracker: replayTracker(sample), attempt: a, rotation0: rec.samples[0]!.rotation.pitch, demo, reference, mistake, sticksBy: sticksBy(a?.mode === 'demo', mistake), drill: this.replayDrill(a),
      label: a ? t('disp.replay', { label: a.label }) : t('disp.replayCurrent'),
    };
  }
}

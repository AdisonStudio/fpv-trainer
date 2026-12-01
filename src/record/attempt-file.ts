import type { Attempt, AttemptInput } from '../app/attempts';
import { t } from '../i18n/i18n';
import type { ControlFrame } from '../input/types';
import { PHASE_IDS, type ManeuverDef, type PhaseId } from '../maneuvers/types';
import { ARENAS, type ArenaId } from '../physics/arena';
import type { FlightSample } from '../sim/sample';

/**
 * Trajectory file: the inputs an attempt was made from (recording, maneuver, drone, arena id,
 * demo sticks). Evaluation, metrics and labels are recomputed on import, so they always match
 * the current analysis code.
 */
export const ATTEMPT_FILE_FORMAT = 'fpv-trainer-attempts';
export const ATTEMPT_FILE_VERSION = 1;

interface FileAttempt extends Omit<AttemptInput, 'arena' | 'demo'> {
  arena: ArenaId;
  demoInputs: ControlFrame[] | null;
}

/** 0.01 mm / 0.00001 rad resolution is far below anything shown; it roughly halves the file. */
const round = (_k: string, v: unknown) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e5) / 1e5 : v);

export function exportAttempts(attempts: readonly Attempt[]): string {
  const list: FileAttempt[] = attempts.map((a) => ({
    maneuver: a.maneuver, mode: a.mode, segment: a.segment, recording: a.recording, releasedT: a.releasedT,
    demoOffset: a.demoOffset, completed: a.completed, drone: a.drone, arena: a.arena.id, demoInputs: a.demo?.inputs ?? null, mistake: a.mistake ?? null, drill: a.drill ?? null,
  }));
  return JSON.stringify({ format: ATTEMPT_FILE_FORMAT, version: ATTEMPT_FILE_VERSION, attempts: list }, round);
}

/** Parses and checks a trajectory file; throws a translated, specific reason when it is unusable. */
export function parseAttempts(text: string): AttemptInput[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error(t('settings.badJson', { reason: e instanceof Error ? e.message : String(e) }));
  }
  const file = data as { format?: unknown; version?: unknown; attempts?: unknown };
  if (!isObj(file) || file.format !== ATTEMPT_FILE_FORMAT) throw new Error(t('file.format'));
  if (file.version !== ATTEMPT_FILE_VERSION) throw new Error(t('file.version', { got: String(file.version), need: ATTEMPT_FILE_VERSION }));
  if (!Array.isArray(file.attempts) || !file.attempts.length) throw new Error(t('file.empty'));
  return file.attempts.map((raw: unknown, n) => {
    try {
      return toInput(raw);
    } catch (e) {
      throw new Error(t('file.bad', { n: n + 1, what: e instanceof Error ? e.message : String(e) }));
    }
  });
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function need(ok: boolean, what: string): void {
  if (!ok) throw new Error(what);
}

/** Every listed key of `o` (at `path`) is a finite number. */
function nums(o: unknown, keys: readonly string[], path: string): void {
  need(isObj(o), path);
  for (const k of keys) need(isNum((o as Record<string, unknown>)[k]), `${path}.${k}`);
}

const XYZ = ['x', 'y', 'z'] as const;

function checkSample(s: unknown, path: string): void {
  need(isObj(s), path);
  const o = s as unknown as FlightSample;
  need(isNum(o.t) && isNum(o.thrust) && typeof o.phase === 'string', path);
  nums(o.input, ['t', 'roll', 'pitch', 'yaw', 'throttle'], `${path}.input`);
  need(typeof o.input.arm === 'boolean' && ['acro', 'angle', 'horizon'].includes(o.input.mode), `${path}.input`);
  nums(o.rateTarget, XYZ, `${path}.rateTarget`);
  nums(o.rotation, ['roll', 'pitch', 'yaw'], `${path}.rotation`);
  nums(o.state, [], `${path}.state`);
  for (const k of ['pos', 'vel', 'omega'] as const) nums(o.state[k], XYZ, `${path}.state.${k}`);
  nums(o.state.q, ['x', 'y', 'z', 'w'], `${path}.state.q`);
  need(typeof o.state.landed === 'boolean' && typeof o.state.crashed === 'boolean', `${path}.state`);
  need(o.state.crashReason === null || typeof o.state.crashReason === 'string', `${path}.state.crashReason`);
}

function checkManeuver(m: unknown): void {
  nums(m, ['direction', 'rotationDeg', 'doneDeg', 'startRateDps', 'ghostStepDeg', 'passStreak'], 'maneuver');
  const d = m as ManeuverDef;
  need(typeof d.id === 'string' && typeof d.name === 'string' && typeof d.description === 'string', 'maneuver.id');
  nums(d.start, ['altitude', 'pitchDeg', 'speed'], 'maneuver.start');
  nums(d.recovery, ['tiltDeg', 'rateDps', 'vSpeed', 'holdMs'], 'maneuver.recovery');
  nums(d.thresholds, ['maxLossM', 'offAxisDeg', 'recoveryMs', 'wobbleDeg', 'releaseLateDeg', 'wrongWayDeg', 'timeoutMs', 'releaseThrottleTol'], 'maneuver.thresholds');
  nums(d.demo, ['hoverMs', 'punchThrottle', 'punchMs', 'flipThrottle', 'releaseDeg'], 'maneuver.demo');
  need(Array.isArray(d.phases) && d.phases.every((p) => isObj(p) && PHASE_IDS.includes(p.id)
    && (['name', 'goal', 'left', 'right'] as const).every((k) => typeof p[k] === 'string')), 'maneuver.phases');
  need(d.mistakes === undefined || (Array.isArray(d.mistakes) && d.mistakes.every((x) => isObj(x) && typeof x.id === 'string'
    && typeof x.name === 'string' && typeof x.hint === 'string' && PHASE_IDS.includes(x.phase as PhaseId) && isObj(x.demo))), 'maneuver.mistakes');
}

function toInput(raw: unknown): AttemptInput {
  need(isObj(raw), 'attempt');
  const a = raw as unknown as FileAttempt;
  need(typeof a.arena === 'string' && a.arena in ARENAS, `arena ${String(a.arena)}`);
  if (a.maneuver !== null) checkManeuver(a.maneuver);
  need(a.mode === null || ['demo', 'segment', 'practice'].includes(a.mode), 'mode');
  need(a.mistake === undefined || a.mistake === null || typeof a.mistake === 'string', 'mistake');
  need(a.drill === undefined || a.drill === null || (isObj(a.drill) && typeof a.drill.id === 'string' && ['left', 'right', 'eight'].includes(a.drill.side)), 'drill');
  need(a.segment === null || PHASE_IDS.includes(a.segment), 'segment');
  need(isNum(a.releasedT) && (a.demoOffset === null || isNum(a.demoOffset)) && typeof a.completed === 'boolean', 'releasedT');
  nums(a.drone, ['propInch', 'motorCount', 'motorThrustKgf', 'massKg', 'wheelbaseMm', 'cameraUptiltDeg', 'dragCoeff', 'linearDrag', 'rateTimeConstantS'], 'drone');
  need(isObj(a.recording) && typeof a.recording.truncated === 'boolean' && Array.isArray(a.recording.samples) && a.recording.samples.length > 1, 'recording');
  a.recording.samples.forEach((s, i) => {
    checkSample(s, `samples[${i}]`);
    need(i === 0 || s.t >= a.recording.samples[i - 1]!.t, `samples[${i}].t`);
  });
  need(a.demoInputs === null || (Array.isArray(a.demoInputs) && a.demoInputs.every((f) => isObj(f) && isNum(f.t) && isNum(f.pitch) && isNum(f.throttle))), 'demoInputs');
  return {
    maneuver: a.maneuver, mode: a.mode, segment: a.segment, recording: a.recording, releasedT: a.releasedT, demoOffset: a.demoOffset,
    completed: a.completed, drone: a.drone, arena: ARENAS[a.arena], demo: a.demoInputs ? { inputs: a.demoInputs, samples: [] } : null, mistake: a.mistake ?? null, drill: a.drill ?? null,
  };
}

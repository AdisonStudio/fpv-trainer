import { describe, expect, it } from 'vitest';
import { AttemptLog, type Attempt } from '../src/app/attempts';
import { Session } from '../src/app/session';
import { DEFAULT_DRONE } from '../src/config/drone';
import { BACKFLIP } from '../src/maneuvers/backflip';
import { ARENAS } from '../src/physics/arena';
import { exportAttempts, parseAttempts } from '../src/record/attempt-file';
import { NEUTRAL } from '../src/sim/input-timeline';
import { FC } from './helpers';

/** A finished demo attempt, made the way the app makes them. */
function demoAttempt(): Attempt {
  const s = new Session({ drone: DEFAULT_DRONE, arena: ARENAS.dome, fc: FC, maneuver: BACKFLIP, mode: 'demo', segment: 'prep', speed: 1, startAltitude: 10, passStreak: 3, demo: null, mistake: null, drill: null, side: null });
  for (let i = 0; i < 300; i++) s.advance(1000 / 60, { ...NEUTRAL }, false);
  return s.log.last!;
}

describe('trajectory files', () => {
  it('round-trips an attempt: same evaluation, arena and demo sticks; marked imported, no streak', () => {
    const a = demoAttempt();
    const log = new AttemptLog();
    const [input] = parseAttempts(exportAttempts([a]));
    const b = log.add(input!, true);
    expect(b.imported).toBe(true);
    expect(b.label).toContain('[匯入]');
    expect(b.arena).toBe(ARENAS.dome);
    expect(b.recording.samples.length).toBe(a.recording.samples.length);
    expect(b.evaluation?.status).toBe(a.evaluation?.status);
    expect(b.evaluation?.flags).toEqual(a.evaluation?.flags);
    expect(b.metrics.maxLoss).toBeCloseTo(a.metrics.maxLoss, 3);
    expect(b.demo?.inputs.length).toBe(a.demo?.inputs.length);
    const practice = parseAttempts(exportAttempts([{ ...a, mode: 'practice' }]))[0]!;
    log.add(practice, true);
    expect(log.streak).toBe(0);
  });

  it('keeps the mistake id of a mistake demo', () => {
    const a = demoAttempt();
    const [input] = parseAttempts(exportAttempts([{ ...a, mistake: 'late-brake' }]));
    expect(new AttemptLog().add(input!, true).label).toContain('✗');
  });

  it('exports several attempts in one file', () => {
    const a = demoAttempt();
    expect(parseAttempts(exportAttempts([a, a])).length).toBe(2);
  });

  it('rejects unusable files with a specific reason', () => {
    const good = JSON.parse(exportAttempts([demoAttempt()]));
    const variant = (change: (f: typeof good) => void) => {
      const f = structuredClone(good);
      change(f);
      return () => parseAttempts(JSON.stringify(f));
    };
    expect(() => parseAttempts('not json')).toThrow(/JSON/);
    expect(() => parseAttempts('{"format":"other"}')).toThrow(/不是 FPV 動作教練的軌跡檔/);
    expect(variant((f) => (f.version = 99))).toThrow(/版本 99/);
    expect(variant((f) => (f.attempts = []))).toThrow(/沒有紀錄/);
    expect(variant((f) => (f.attempts[0].arena = 'moon'))).toThrow(/第 1 筆.*arena moon/);
    expect(variant((f) => (f.attempts[0].recording.samples[5].state.pos.y = 'high'))).toThrow(/samples\[5\]\.state\.pos\.y/);
    expect(variant((f) => (f.attempts[0].recording.samples[3].t = -1))).toThrow(/samples\[3\]\.t/);
    expect(variant((f) => delete f.attempts[0].maneuver.thresholds.maxLossM)).toThrow(/maneuver\.thresholds\.maxLossM/);
  });
});

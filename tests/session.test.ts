import { describe, expect, it } from 'vitest';
import { Session, type SessionConfig } from '../src/app/session';
import { DEFAULT_DRONE } from '../src/config/drone';
import { hoverStick } from '../src/fc/command';
import type { ControlFrame } from '../src/input/types';
import { BACKFLIP } from '../src/maneuvers/backflip';
import { ARENAS } from '../src/physics/arena';
import { NEUTRAL } from '../src/sim/input-timeline';
import { FC } from './helpers';

const HOVER = hoverStick(FC, DEFAULT_DRONE);
const base: SessionConfig = {
  drone: DEFAULT_DRONE, arena: ARENAS.gym, fc: FC, maneuver: BACKFLIP, mode: 'practice',
  segment: 'prep', speed: 1, startAltitude: 10, passStreak: 3, demo: null, mistake: null, drill: null, side: null,
};
const FRAME = 1000 / 60;
const run = (s: Session, ms: number, sticks: Partial<ControlFrame> = {}, armed = true) => {
  for (let i = 0; i < Math.round(ms / FRAME); i++) s.advance(FRAME, { ...NEUTRAL, arm: armed, ...sticks }, armed);
};

describe('maneuver start and release', () => {
  it('holds the craft mid-air until armed with throttle at hover ±5%', () => {
    const s = new Session(base);
    expect(s.latest.state.pos.y).toBeCloseTo(10.0, 1);
    run(s, 500, { throttle: 0 }, false);
    expect(s.trackerView?.status).toBe('Ready');
    run(s, 500, { throttle: 0 });
    expect(s.held).toBe(true);
    expect(s.trackerView?.status).toBe('Armed');
    run(s, 500, { throttle: HOVER + 0.1 });
    expect(s.held).toBe(true);
    run(s, 50, { throttle: HOVER + 0.03 });
    expect(s.held).toBe(false);
    expect(s.trackerView?.status).toBe('Flying');
    expect(s.latest.state.pos.y).toBeCloseTo(10, 0);
  });

  it('reset puts it back at the start, clears the recording and keeps settings', () => {
    const s = new Session(base);
    run(s, 50, { throttle: HOVER });
    run(s, 1000, { throttle: 0.8 });
    expect(s.latest.state.pos.y).toBeGreaterThan(11);
    s.reset();
    expect(s.held).toBe(true);
    expect(s.recording.length).toBe(0);
    expect(s.latest.state.pos.y).toBeCloseTo(10.0, 1);
    expect(s.config.fc).toBe(FC);
  });
});

describe('modes', () => {
  it('demo speed changes at once without restarting the demo', () => {
    const s = new Session({ ...base, mode: 'demo', speed: 1 });
    run(s, 500, {}, false);
    const t1 = s.latest.t;
    s.setSpeed(0.1);
    run(s, 500, {}, false);
    expect(s.latest.t - t1).toBeCloseTo(50, -1); // 0.5 s real at 0.1× = 50 ms of flight
    expect(s.latest.t).toBeGreaterThan(t1); // not restarted
  });

  it('demo plays the flip by itself, logs a clean attempt, and slow motion stretches time', () => {
    const s = new Session({ ...base, mode: 'demo' });
    expect(s.held).toBe(false);
    run(s, 5000, {}, false);
    const a = s.log.last;
    expect(a?.evaluation?.status).toBe('complete');
    expect(a?.evaluation?.flags).toEqual([]);
    expect(s.result).toBe(a); // shown in the metrics row…
    s.reset();
    expect(s.result).toBeNull(); // …until reset (spec: reset clears the metrics)
    expect(s.log.last).toBe(a); // history keeps it

    const slow = new Session({ ...base, mode: 'demo', speed: 0.25 });
    run(slow, 1000, {}, false);
    expect(Math.abs(slow.latest.t - 250)).toBeLessThanOrEqual(2); // no drift from frame/step rounding
  });

  it('segment practice can start at the rotation, inverted-bound, from the demo state', () => {
    const s = new Session({ ...base, mode: 'segment', segment: 'rotate' });
    expect(s.trackerView?.phase).toBe('rotate');
    expect(s.held).toBe(true);
    expect(s.releaseAt).toBeCloseTo(BACKFLIP.demo.flipThrottle);
    expect(s.latest.state.omega.x).toBeGreaterThan(5); // already spinning
    run(s, 50, { throttle: s.releaseAt, pitch: -1 });
    expect(s.held).toBe(false);
    expect(s.demoFrame(s.latest.t)?.pitch).toBe(-1); // overlay lines up with the demo
  });

  it('only clean full practice runs build the pass streak', () => {
    const s = new Session(base);
    run(s, 50, { throttle: HOVER });
    run(s, 3000, { throttle: HOVER }); // hovers but never flips
    s.reset();
    expect(s.log.last?.evaluation?.status).toBe('incomplete');
    expect(s.log.streak).toBe(0);
  });
});

describe('free flight attempts', () => {
  it('each takeoff-to-landing becomes an attempt with metrics', () => {
    const s = new Session({ ...base, maneuver: null });
    run(s, 300, { throttle: 0 }, false);
    expect(s.recording.length).toBe(0); // nothing recorded while sitting on the pad
    run(s, 50, { throttle: 0 });
    run(s, 600, { throttle: 0.45 });
    run(s, 1000, { throttle: HOVER });
    run(s, 12000, { throttle: HOVER * 0.95 });
    expect(s.log.all.length).toBe(1);
    expect(s.log.last?.metrics.maxAlt).toBeGreaterThan(1);
    expect(s.latest.state.landed).toBe(true);
  });
});

describe('stick timing finer than the display', () => {
  it('polled frames inside one long display frame fly the same as many short frames', () => {
    const sticks = (i: number): ControlFrame => ({ ...NEUTRAL, arm: true, throttle: i < 10 ? 0.6 : 0.2, pitch: i >= 15 && i < 22 ? -1 : 0 });
    const fine = new Session({ ...base, maneuver: null });
    const coarse = new Session({ ...base, maneuver: null });
    fine.advance(4, { ...NEUTRAL, arm: true }, true);
    coarse.advance(4, { ...NEUTRAL, arm: true }, true);
    for (let i = 0; i < 25; i++) fine.advance(4, sticks(i), true); // 25 frames of 4 ms
    const polled = Array.from({ length: 25 }, (_, i) => ({ ...sticks(i), t: i * 4 }));
    coarse.advance(100, sticks(24), true, polled); // one 100 ms frame carrying the same polls
    expect(coarse.latest.state).toEqual(fine.latest.state);
    expect(coarse.latest.t).toBe(fine.latest.t);
  });
});

describe('Level 1 drills in the session', () => {
  it('a drill starts held mid-air, releases at hover throttle, ends by its evaluation and is logged', () => {
    const s = new Session({ ...base, maneuver: null, arena: ARENAS.grass, drill: 'hover', side: null });
    const start = ARENAS.grass.start;
    expect(s.held).toBe(true);
    expect(s.latest.state.pos.y - start.y).toBeCloseTo(3, 1);
    expect(s.latest.state.pos.z - start.z).toBeCloseTo(-6, 1);
    run(s, 300, { throttle: HOVER }); // released
    expect(s.held).toBe(false);
    run(s, 11_000, { throttle: HOVER });
    const a = s.log.last;
    expect(a?.drill).toEqual({ id: 'hover', side: 'right' });
    expect(a?.drillResult?.done).toBe(true);
    expect(a?.drillResult?.checks.find((c) => c.id === 'drift')?.ok).toBe(true); // hands off at hover: stays put
    expect(a?.label).toMatch(/懸停定點/);
  });
});

describe('a finished demo', () => {
  it('stops: no more simulation time after its attempt is logged, until a reset', () => {
    const s = new Session({ ...base, mode: 'demo' });
    for (let i = 0; i < 400 && !s.demoOver; i++) s.advance(1000 / 60, { ...NEUTRAL }, false);
    expect(s.demoOver).toBe(true);
    expect(s.log.all.length).toBe(1);
    s.reset();
    expect(s.demoOver).toBe(false);
  });
});


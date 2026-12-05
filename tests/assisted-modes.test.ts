import { describe, expect, it } from 'vitest';
import { ASSIST } from '../src/fc/assisted';
import type { ControlFrame } from '../src/input/types';
import { tiltDeg } from '../src/math/quat';
import { vec3 } from '../src/math/vec3';
import { airborneAt, type DroneState } from '../src/physics/state';
import type { Wind } from '../src/physics/wind';
import { FlightSim } from '../src/sim/flight-sim';
import { InputTimeline } from '../src/sim/input-timeline';
import type { FlightSample } from '../src/sim/sample';
import { CONFIG } from './helpers';

type Seg = [ms: number, sticks: Partial<ControlFrame>];
const START = vec3(-15, 20, 45); // clear of the field's trees for every run below

/** Flies segments (throttle centred unless set) from 20 m up, or from `start`; returns every 10 ms sample. */
function fly(mode: ControlFrame['mode'], segs: Seg[], opts: { wind?: Wind; start?: DroneState | null } = {}): FlightSample[] {
  const tl = new InputTimeline();
  let t = 0;
  for (const [ms, sticks] of segs) for (const end = t + ms; t < end; t += 4) tl.push({ t, roll: 0, pitch: 0, yaw: 0, throttle: 0.5, arm: true, mode, ...sticks });
  const sim = new FlightSim({ ...CONFIG, ...(opts.wind && { wind: opts.wind }) });
  if (opts.start !== null) sim.reset(sim.settings, opts.start ?? airborneAt(START));
  const out: FlightSample[] = [];
  for (let x = 0; x < t; x += 10) {
    sim.advanceTo(x, tl);
    out.push(sim.latest);
  }
  return out;
}
const last = (s: FlightSample[]) => s[s.length - 1]!.state;
const speed = (st: DroneState) => Math.hypot(st.vel.x, st.vel.z);

describe('DJI-style P mode', () => {
  it('centred sticks hold the spot and the height', () => {
    const end = last(fly('dji-p', [[6000, {}]]));
    expect(Math.hypot(end.pos.x - START.x, end.pos.z - START.z)).toBeLessThan(0.3);
    expect(Math.abs(end.pos.y - START.y)).toBeLessThan(0.3);
  });

  it('full forward flies along the nose at the top speed; releasing brakes to a stop and holds there', () => {
    const run = fly('dji-p', [[5000, { pitch: 1 }], [5000, {}]]);
    const cruising = run[499]!.state;
    expect(cruising.vel.z).toBeLessThan(-ASSIST.maxSpeed * 0.85); // nose points −z at the start
    expect(Math.abs(cruising.vel.x)).toBeLessThan(0.3);
    const stopped = run[799]!.state; // 3 s after release
    expect(speed(stopped)).toBeLessThan(0.3);
    expect(Math.abs(last(run).pos.z - stopped.pos.z)).toBeLessThan(0.5); // stays put
    expect(Math.abs(last(run).pos.y - START.y)).toBeLessThan(0.5);
  });

  it('holds its spot in a 5 m/s crosswind to within about a metre', () => {
    const end = last(fly('dji-p', [[10_000, {}]], { wind: { speed: 5, from: 'left', gust: false } }));
    expect(Math.hypot(end.pos.x - START.x, end.pos.z - START.z)).toBeLessThan(1.5);
  });
});

describe('DJI-style A mode', () => {
  it('the stick sets a tilt; released, the craft levels but coasts on (no position hold) at the same height', () => {
    const run = fly('dji-a', [[2000, { pitch: 1 }], [2000, {}]]);
    expect(tiltDeg(run[199]!.state.q)).toBeCloseTo(ASSIST.maxTiltDeg, -1);
    const after = last(run);
    expect(tiltDeg(after.q)).toBeLessThan(3);
    expect(speed(after)).toBeGreaterThan(1.5); // still drifting 2 s after release
    expect(Math.abs(after.pos.y - START.y)).toBeLessThan(0.5);
  });

  it('drifts with the wind when the sticks are centred', () => {
    const end = last(fly('dji-a', [[6000, {}]], { wind: { speed: 5, from: 'left', gust: false } }));
    expect(Math.hypot(end.pos.x - START.x, end.pos.z - START.z)).toBeGreaterThan(5);
  });
});

describe('P and A: throttle, limits, landing', () => {
  for (const mode of ['dji-p', 'dji-a'] as const) {
    it(`${mode}: throttle up climbs at the set rate, centre holds the new height`, () => {
      const run = fly(mode, [[3000, { throttle: 1 }], [3000, {}]]);
      expect(run[299]!.state.vel.y).toBeCloseTo(ASSIST.climb, 0);
      const h = run[349]!.state.pos.y;
      expect(Math.abs(last(run).pos.y - h)).toBeLessThan(0.3);
    });

    it(`${mode}: full roll and pitch never tilt past the limit (no flips)`, () => {
      const run = fly(mode, [[3000, { roll: 1, pitch: -1 }]]);
      expect(Math.max(...run.map((s) => tiltDeg(s.state.q)))).toBeLessThan(ASSIST.maxTiltDeg + 3);
    });

    it(`${mode}: full throttle down from 20 m lands softly`, () => {
      const run = fly(mode, [[20_000, { throttle: 0 }]]);
      expect(last(run).landed).toBe(true);
      expect(last(run).crashed).toBe(false);
    });

    it(`${mode}: takes off from the pad with throttle up`, () => {
      const run = fly(mode, [[500, { throttle: 0 }], [2000, { throttle: 1 }]], { start: null });
      expect(last(run).pos.y).toBeGreaterThan(3);
      expect(last(run).crashed).toBe(false);
    });
  }
});

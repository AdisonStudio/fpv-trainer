import { describe, expect, it } from 'vitest';
import { DEFAULT_DRONE } from '../src/config/drone';
import { DEFAULT_SETTINGS, exportSettings, importSettings } from '../src/config/settings';
import { loadSettings, saveSettings, SETTINGS_KEY } from '../src/config/settings-store';
import { hoverStick } from '../src/fc/command';
import { axisRate, BETAFLIGHT_DEFAULT, rateTarget } from '../src/fc/rates';
import { DEFAULT_THROTTLE, stickFor, throttleCurve } from '../src/fc/throttle';
import { NEUTRAL } from '../src/sim/input-timeline';
import { Player } from '../src/record/player';
import { Recorder } from '../src/record/recording';
import { generateDemo } from '../src/maneuvers/demo';
import { BACKFLIP } from '../src/maneuvers/backflip';
import { CONFIG, FC } from './helpers';

/** Betaflight Actual rates, written out independently for the comparison. */
const bf = (u: number, center: number, max: number, expo: number) =>
  u * center + Math.max(0, max - center) * Math.abs(u) * (u ** 5 * expo + u * (1 - expo));

describe('Actual rates (Betaflight formula)', () => {
  it.each([
    [70, 670, 0], [70, 670, 0.54], [200, 900, 0.3], [400, 300, 0.2],
  ])('matches Betaflight within 1%% for center %i, max %i, expo %f', (c, m, e) => {
    for (let u = -1; u <= 1.0001; u += 0.05) {
      const want = bf(u, c, m, e);
      expect(Math.abs(axisRate(u, { center: c, max: m, expo: e }, 'actual') - want)).toBeLessThanOrEqual(Math.abs(want) * 0.01 + 1e-9);
    }
  });

  it('reaches the max rate at full stick and the centre sensitivity near centre', () => {
    expect(axisRate(1, BETAFLIGHT_DEFAULT.pitch, 'actual')).toBe(670);
    expect(axisRate(-1, BETAFLIGHT_DEFAULT.pitch, 'actual')).toBe(-670);
    expect(axisRate(0.01, BETAFLIGHT_DEFAULT.pitch, 'actual') / 0.01).toBeCloseTo(76, 0); // 70 + tiny curve
    expect(axisRate(0.5, { center: 70, max: 670, expo: 0.5 }, 'actual')).toBeCloseTo(114.6875);
  });

  it('pulling the pitch stick back pitches the nose up (backflip direction)', () => {
    expect(rateTarget({ ...NEUTRAL, pitch: -1 }, BETAFLIGHT_DEFAULT).x).toBeGreaterThan(0);
  });
});

describe('throttle curve', () => {
  it('is a straight line by default', () => {
    for (const x of [0, 0.25, 0.5, 0.9, 1]) expect(throttleCurve(x, DEFAULT_THROTTLE)).toBeCloseTo(x);
  });

  it('expo flattens the curve around mid, and min/max scale the output', () => {
    const flat = { ...DEFAULT_THROTTLE, mid: 0.4, expo: 1 };
    expect(throttleCurve(0.4, flat)).toBeCloseTo(0.4);
    const slope = (s: typeof flat) => (throttleCurve(0.42, s) - throttleCurve(0.38, s)) / 0.04;
    expect(slope(flat)).toBeLessThan(0.1);
    expect(throttleCurve(0, { ...DEFAULT_THROTTLE, min: 0.1, max: 0.8 })).toBeCloseTo(0.1);
    expect(throttleCurve(1, { ...DEFAULT_THROTTLE, min: 0.1, max: 0.8 })).toBeCloseTo(0.8);
  });

  it('changes the throttle needed to hover', () => {
    expect(hoverStick(FC, DEFAULT_DRONE)).toBeCloseTo(0.329, 2);
    const low = { ...FC, throttle: { ...DEFAULT_THROTTLE, max: 0.6 } };
    expect(hoverStick(low, DEFAULT_DRONE)).toBeGreaterThan(0.5);
    expect(stickFor(0.3, { ...DEFAULT_THROTTLE, mid: 0.3, expo: 0.6 })).toBeCloseTo(0.3);
  });
});

describe('settings', () => {
  it('export then import gives the same settings', () => {
    const custom = { ...DEFAULT_SETTINGS, activeProfile: 2, throttle: { mid: 0.4, expo: 0.3, min: 0.05, max: 0.95 } };
    expect(importSettings(exportSettings(custom))).toEqual(custom);
  });

  it('rejects bad files with a reason', () => {
    expect(() => importSettings('{')).toThrow(/JSON/);
    expect(() => importSettings(JSON.stringify({ ...DEFAULT_SETTINGS, version: 99 }))).toThrow(/版本/);
    const bad = { ...DEFAULT_SETTINGS, rateProfiles: [{ ...BETAFLIGHT_DEFAULT, roll: { center: 70, max: 5000, expo: 0 } }, ...DEFAULT_SETTINGS.rateProfiles.slice(1)] };
    expect(() => importSettings(JSON.stringify(bad))).toThrow(/roll/);
  });

  it('survives a reload, and a damaged copy is kept aside', () => {
    const map = new Map<string, string>();
    const store = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
    const custom = { ...DEFAULT_SETTINGS, activeProfile: 1 };
    saveSettings(store, custom);
    expect(loadSettings(store)).toEqual({ settings: custom, problem: null });
    map.set(SETTINGS_KEY, '{oops');
    expect(loadSettings(store).problem).toMatch(/無效/);
    expect(map.get(`${SETTINGS_KEY}.invalid`)).toBe('{oops');
  });
});

describe('recording and replay', () => {
  const run = generateDemo(BACKFLIP, BACKFLIP.demo, CONFIG);
  const rec = new Recorder();
  for (const s of run.samples) rec.push(s);
  const recording = rec.recording();

  it('keeps one sample every 8 ms plus the newest one', () => {
    expect(recording.samples.length).toBeGreaterThan(run.samples.length / 4 - 2);
    expect(recording.samples.at(-1)).toBe(run.samples.at(-1));
  });

  it('plays, pauses, changes speed and seeks without leaving the recording', () => {
    const p = new Player(recording);
    p.togglePlay();
    p.speed = 0.5;
    p.tick(1000);
    expect(p.relativeT).toBeCloseTo(500, -1);
    p.togglePlay();
    p.tick(1000);
    expect(p.relativeT).toBeCloseTo(500, -1);
    p.seek(1e9);
    expect(p.atEnd).toBe(true);
    expect(p.sample).toBe(recording.samples.at(-1));
    p.seek(-5);
    expect(p.sample).toBe(recording.samples[0]);
  });
});

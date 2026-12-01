import { t } from '../i18n/i18n';
import { DEG, type Vec3 } from '../math/vec3';
import type { ControlFrame } from '../input/types';

export const RATE_AXES = ['roll', 'pitch', 'yaw'] as const;
export type RateAxis = (typeof RATE_AXES)[number];
export type RatesType = 'actual' | 'linear';

/** Per-axis rate settings in deg/s. `linear` uses only `max`. */
export interface AxisRates {
  center: number; // centre sensitivity, deg/s (Actual rates)
  max: number; // rate at full stick, deg/s
  expo: number; // 0..1 (Betaflight shows 0.00–1.00)
}

export interface RateProfile {
  name: string;
  type: RatesType;
  roll: AxisRates;
  pitch: AxisRates;
  yaw: AxisRates;
}

/** Pilot-convention per-axis values (deg or deg/s; + = same sign as the stick). */
export type PilotAxes = Record<RateAxis, number>;

export const MAX_RATE = 1998; // Betaflight setpoint limit
const axis = (center: number, max: number, expo: number): AxisRates => ({ center, max, expo });

/** Betaflight defaults: Actual, centre 70, max 670, expo 0 on every axis (src/main/fc/controlrate_profile.c). */
export const BETAFLIGHT_DEFAULT: RateProfile = {
  name: 'Betaflight default', type: 'actual', roll: axis(70, 670, 0), pitch: axis(70, 670, 0), yaw: axis(70, 670, 0),
};
/** The Phase 2 linear rates, kept as a profile so earlier recordings stay comparable. */
export const LINEAR_PHASE2: RateProfile = {
  name: 'Linear 600/600/400', type: 'linear', roll: axis(600, 600, 0), pitch: axis(600, 600, 0), yaw: axis(400, 400, 0),
};

/**
 * Stick u (−1..1) → deg/s.
 * Actual rates (Betaflight applyActualRates):
 *   rate = u·c + max(0, m − c) · |u| · (u⁵·e + u·(1 − e))
 */
export function axisRate(u: number, a: AxisRates, type: RatesType): number {
  if (type === 'linear') return u * a.max;
  const expoTerm = Math.abs(u) * (u ** 5 * a.expo + u * (1 - a.expo));
  return u * a.center + Math.max(0, a.max - a.center) * expoTerm;
}

/**
 * Stick → body-frame angular-velocity target in rad/s.
 * Body frame: +X right, +Y up, −Z forward (nose). Signs follow the right-hand rule:
 * pitch stick forward = nose down = −X, roll right = right side down = −Z, yaw right = −Y.
 */
export function rateTarget(frame: ControlFrame, p: RateProfile): Vec3 {
  return {
    x: -axisRate(frame.pitch, p.pitch, p.type) * DEG,
    y: -axisRate(frame.yaw, p.yaw, p.type) * DEG,
    z: -axisRate(frame.roll, p.roll, p.type) * DEG,
  };
}

/** Body rates expressed the way a pilot reads them (deg/s, + = same sign as the stick). */
export function pilotRates(bodyRad: Vec3): PilotAxes {
  return { pitch: -bodyRad.x / DEG, yaw: -bodyRad.y / DEG, roll: -bodyRad.z / DEG };
}

/** Returns a reason when the profile cannot be used, else null. */
export function rateProfileProblem(p: RateProfile): string | null {
  if (p.type !== 'actual' && p.type !== 'linear') return t('rates.unknownType', { type: String(p.type) });
  for (const k of RATE_AXES) {
    const a = p[k];
    const ok = (v: number, lo: number, hi: number) => Number.isFinite(v) && v >= lo && v <= hi;
    if (!a || !ok(a.max, 1, MAX_RATE)) return t('rates.max', { axis: k, max: MAX_RATE });
    if (!ok(a.center, 0, MAX_RATE)) return t('rates.center', { axis: k, max: MAX_RATE });
    if (!ok(a.expo, 0, 1)) return t('rates.expo', { axis: k });
  }
  return null;
}

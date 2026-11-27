import { DEG, type Vec3 } from '../math/vec3';
import type { ControlFrame } from '../input/types';

/** Phase 2: linear rates, deg/s at full stick. Actual rates and expo arrive in Phase 3. */
export interface LinearRates {
  roll: number;
  pitch: number;
  yaw: number;
}

export const DEFAULT_RATES: LinearRates = { roll: 600, pitch: 600, yaw: 400 }; // [GUESS]
export const MAX_RATE = 1800;

/**
 * Stick → body-frame angular-velocity target in rad/s.
 * Body frame: +X right, +Y up, -Z forward (nose). Signs follow the right-hand rule:
 * pitch stick forward = nose down = -X, roll right = right side down = -Z, yaw right = -Y.
 */
export function rateTarget(frame: ControlFrame, rates: LinearRates): Vec3 {
  return {
    x: -frame.pitch * rates.pitch * DEG,
    y: -frame.yaw * rates.yaw * DEG,
    z: -frame.roll * rates.roll * DEG,
  };
}

/** Body rates expressed the way a pilot reads them (deg/s, + = same sign as the stick). */
export function pilotRates(bodyRad: Vec3): LinearRates {
  return { pitch: -bodyRad.x / DEG, yaw: -bodyRad.y / DEG, roll: -bodyRad.z / DEG };
}

export function validRates(r: LinearRates): boolean {
  return [r.roll, r.pitch, r.yaw].every((v) => Number.isFinite(v) && v > 0 && v <= MAX_RATE);
}

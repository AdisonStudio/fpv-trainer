import { t } from '../i18n/i18n';
import { hoverThrottle, thrustN, type DroneSpec } from '../config/drone';
import type { ControlFrame } from '../input/types';
import type { Quat } from '../math/quat';
import { levelRates } from './level';
import type { Command } from '../physics/step';
import { rateTarget, type RateProfile } from './rates';
import { stickFor, throttleCurve, type ThrottleSettings } from './throttle';

export interface FcSettings {
  rates: RateProfile;
  throttle: ThrottleSettings;
}

/**
 * Flight-controller layer: sticks (+ attitude for the self-levelling modes) → angular-rate target
 * and total thrust. The flight mode comes from the frame. Disarmed = no thrust.
 */
export function command(frame: ControlFrame, fc: FcSettings, drone: DroneSpec, q: Quat): Command {
  return {
    rateTarget: frame.mode === 'acro' ? rateTarget(frame, fc.rates) : levelRates(frame, q, fc.rates, frame.mode),
    thrust: frame.arm ? thrustN(drone, throttleCurve(frame.throttle, fc.throttle)) : 0,
  };
}

/** Throttle stick that hovers when level, after the throttle curve. */
export function hoverStick(fc: FcSettings, drone: DroneSpec): number {
  const stick = stickFor(hoverThrottle(drone), fc.throttle);
  if (stick === null) throw new Error(t('throttle.cannotHover'));
  return stick;
}

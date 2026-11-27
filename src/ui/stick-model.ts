import type { ControlFrame } from '../input/types';

export interface StickPoint {
  left: number; // % from the left edge of the stick box
  top: number; // % from the top edge of the stick box
}

const fromAxis = (value: number): number => (value + 1) * 50;

// Mode 2: left stick = yaw + throttle, right stick = roll + pitch.
export function stickPoints(frame: ControlFrame): { left: StickPoint; right: StickPoint } {
  return {
    left: { left: fromAxis(frame.yaw), top: (1 - frame.throttle) * 100 },
    right: { left: fromAxis(frame.roll), top: 100 - fromAxis(frame.pitch) },
  };
}

export const percent = (value: number): string => `${Math.round(value * 100)}%`;

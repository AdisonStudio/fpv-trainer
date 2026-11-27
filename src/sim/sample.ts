import type { ControlFrame } from '../input/types';
import type { Vec3 } from '../math/vec3';
import type { DroneState } from '../physics/state';

/** The one record every panel reads; live view and replay share it (spec: 同步資料模型). */
export interface FlightSample {
  t: number; // simulation time, ms
  input: ControlFrame;
  rateTarget: Vec3; // deg/s, body frame
  state: DroneState;
  thrust: number; // N
  phase: string;
}

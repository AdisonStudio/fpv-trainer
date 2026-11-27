import { IDENTITY, type Quat } from '../math/quat';
import type { Vec3 } from '../math/vec3';

export interface DroneState {
  pos: Vec3; // m, centre of the craft
  vel: Vec3; // m/s, world frame
  q: Quat; // body → world
  omega: Vec3; // rad/s, body frame
  landed: boolean; // resting on the floor
  crashed: boolean; // frozen until reset
  crashReason: string | null;
}

export function restingAt(point: Vec3, radius: number, q: Quat = IDENTITY): DroneState {
  return {
    pos: { x: point.x, y: point.y + radius, z: point.z },
    vel: { x: 0, y: 0, z: 0 },
    q,
    omega: { x: 0, y: 0, z: 0 },
    landed: true,
    crashed: false,
    crashReason: null,
  };
}

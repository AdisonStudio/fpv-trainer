import { collisionRadiusM, GRAVITY, type DroneSpec } from '../config/drone';
import { integrateBody, rotate } from '../math/quat';
import { add, length, scale, vec3, type Vec3 } from '../math/vec3';
import type { Arena } from './arena';
import { resolveCollisions } from './collision';
import type { DroneState } from './state';

export const STEP_MS = 2; // fixed physics step (spec: ≤ 4 ms)

export interface Command {
  rateTarget: Vec3; // rad/s, body frame
  thrust: number; // N, along body +Y
}

/** One fixed step of rigid-body flight. Pure: same inputs give the same output. */
export function step(s: DroneState, cmd: Command, drone: DroneSpec, arena: Arena, dt = STEP_MS / 1000): DroneState {
  if (s.crashed) return s;
  const thrustWorld = rotate(s.q, vec3(0, cmd.thrust, 0));
  const weight = drone.massKg * GRAVITY;
  if (s.landed && thrustWorld.y <= weight) return s; // sitting on the floor
  const blend = 1 - Math.exp(-dt / drone.rateTimeConstantS);
  const omega = add(s.omega, scale(add(cmd.rateTarget, scale(s.omega, -1)), blend));
  const q = integrateBody(s.q, omega, dt);
  const drag = scale(s.vel, -(drone.linearDrag + drone.dragCoeff * length(s.vel)));
  const force = add(add(rotate(q, vec3(0, cmd.thrust, 0)), drag), vec3(0, -weight, 0));
  const vel = add(s.vel, scale(force, dt / drone.massKg));
  const pos = add(s.pos, scale(vel, dt));
  return resolveCollisions({ ...s, pos, vel, q, omega, landed: false }, arena, collisionRadiusM(drone));
}

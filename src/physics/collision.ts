import { length } from '../math/vec3';
import { tiltDeg, yawOnly } from '../math/quat';
import { ceilingAt, type Arena } from './arena';
import type { DroneState } from './state';

export const CRASH_SPEED = 3; // m/s into a surface [GUESS]
export const LAND_MAX_TILT = 45; // deg [GUESS]

const crash = (s: DroneState, reason: string): DroneState => ({
  ...s,
  vel: { x: 0, y: 0, z: 0 },
  omega: { x: 0, y: 0, z: 0 },
  crashed: true,
  crashReason: reason,
});

/** Keeps the craft inside the arena. Hard hits crash; gentle floor contact lands. */
export function resolveCollisions(s: DroneState, arena: Arena, radius: number): DroneState {
  let { pos, vel } = s;
  const hit: string[] = [];
  const wall = (axis: 'x' | 'z', half: number, name: string) => {
    const limit = half - radius;
    if (Math.abs(pos[axis]) <= limit) return;
    const into = Math.sign(pos[axis]) * vel[axis];
    pos = { ...pos, [axis]: Math.sign(pos[axis]) * limit };
    if (into > CRASH_SPEED) hit.push(`撞到${name}（${into.toFixed(1)} m/s）`);
    if (into > 0) vel = { ...vel, [axis]: 0 };
  };
  if (arena.dome) {
    // Round wall at the front of the stands: push back along the radius.
    const r = Math.hypot(pos.x, pos.z);
    const limit = arena.dome.flyRadius - radius;
    if (r > limit) {
      const n = { x: pos.x / r, z: pos.z / r };
      const into = vel.x * n.x + vel.z * n.z;
      pos = { ...pos, x: n.x * limit, z: n.z * limit };
      if (into > CRASH_SPEED) hit.push(`撞到看台（${into.toFixed(1)} m/s）`);
      if (into > 0) vel = { ...vel, x: vel.x - into * n.x, z: vel.z - into * n.z };
    }
  } else {
    wall('x', arena.halfX, arena.ceiling === null ? '邊界' : '側牆');
    wall('z', arena.halfZ, arena.ceiling === null ? '邊界' : '端牆');
  }
  const roof = ceilingAt(arena, pos.x, pos.z);
  if (roof !== null && pos.y > roof - radius) {
    if (vel.y > CRASH_SPEED) hit.push(`撞到天花板（${vel.y.toFixed(1)} m/s）`);
    pos = { ...pos, y: roof - radius };
    vel = { ...vel, y: Math.min(0, vel.y) };
  }
  let next: DroneState = { ...s, pos, vel };
  if (hit.length) return crash(next, hit.join('、'));
  if (pos.y >= radius) return next;

  const speed = length(vel);
  const tilt = tiltDeg(s.q);
  next = { ...next, pos: { ...pos, y: radius } };
  if (speed > CRASH_SPEED) return crash(next, `撞擊地面（${speed.toFixed(1)} m/s）`);
  if (tilt > LAND_MAX_TILT) return crash(next, `落地時傾角 ${tilt.toFixed(0)}°`);
  return { ...next, vel: { x: 0, y: 0, z: 0 }, omega: { x: 0, y: 0, z: 0 }, q: yawOnly(s.q), landed: true };
}

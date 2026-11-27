import { fromAxisAngle, multiply, rotate, type Quat } from '../math/quat';
import { add, DEG, scale, vec3, type Vec3 } from '../math/vec3';
import type { Arena } from '../physics/arena';

export const EXTERNAL_VIEWS = ['side', 'three-quarter', 'chase', 'top-side'] as const;
export type ExternalView = (typeof EXTERNAL_VIEWS)[number];
export const VIEW_LABEL: Record<ExternalView, string> = {
  side: '側面',
  'three-quarter': '3/4',
  chase: 'Chase',
  'top-side': '俯側',
};

export interface RigSettings {
  view: ExternalView;
  zoom: number; // distance multiplier; < 1 = closer
  chaseDistance: number; // m
  chaseHeight: number; // m
}

export const DEFAULT_RIG: RigSettings = { view: 'side', zoom: 1, chaseDistance: 3, chaseHeight: 1 };
export const ZOOM_RANGE = [0.25, 4] as const;

export interface Pose {
  position: Vec3;
  target: Vec3;
}

const BASE_DISTANCE: Record<ExternalView, number> = { side: 3.5, 'three-quarter': 4, chase: 0, 'top-side': 6 };

/**
 * Camera heading that follows the craft's yaw only while it is roughly upright,
 * so a flip does not swing the side camera to the other side mid-manoeuvre.
 */
export class HeadingTracker {
  heading = 0; // rad, 0 = facing −Z

  update(q: Quat): number {
    const up = rotate(q, vec3(0, 1, 0));
    if (up.y > 0.5) {
      const fwd = rotate(q, vec3(0, 0, -1));
      this.heading = Math.atan2(-fwd.x, -fwd.z);
    }
    return this.heading;
  }

  reset(): void {
    this.heading = 0;
  }
}

/** External camera pose. Only reads the craft position; never touches simulation state. */
export function externalPose(p: Vec3, heading: number, s: RigSettings, arena: Arena): Pose {
  const fwd = vec3(-Math.sin(heading), 0, -Math.cos(heading));
  const right = vec3(Math.cos(heading), 0, -Math.sin(heading));
  const up = vec3(0, 1, 0);
  const d = BASE_DISTANCE[s.view] * s.zoom;
  let offset: Vec3;
  let target = p;
  switch (s.view) {
    case 'side':
      offset = add(scale(right, d), scale(up, 0.15 * d));
      break;
    case 'three-quarter':
      offset = scale(add(add(scale(right, 0.62), scale(fwd, -0.62)), scale(up, 0.48)), d);
      break;
    case 'chase':
      offset = add(scale(fwd, -s.chaseDistance * s.zoom), scale(up, s.chaseHeight * s.zoom));
      target = add(p, scale(fwd, 2));
      break;
    case 'top-side':
      offset = scale(add(scale(up, 0.85), scale(right, 0.5)), d);
      break;
  }
  return { position: keepInside(add(p, offset), arena), target };
}

/** Indoors the camera stays inside the room so walls never block the view. */
function keepInside(c: Vec3, arena: Arena): Vec3 {
  const clamp = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));
  const y = Math.max(0.3, arena.ceiling === null ? c.y : Math.min(c.y, arena.ceiling - 0.3));
  if (arena.ceiling === null) return { ...c, y };
  return { x: clamp(c.x, arena.halfX + 3), y, z: clamp(c.z, arena.halfZ - 0.3) };
}

/** Goggle camera: on the nose, tilted up by `uptiltDeg` about the body X axis. */
export function gogglePose(p: Vec3, q: Quat, uptiltDeg: number): { position: Vec3; q: Quat } {
  return {
    position: add(p, rotate(q, vec3(0, 0.015, -0.07))),
    q: multiply(q, fromAxisAngle(vec3(1, 0, 0), uptiltDeg * DEG)),
  };
}

/** Horizontal FOV → vertical FOV for a given aspect (Three.js uses vertical). */
export const verticalFov = (horizontalDeg: number, aspect: number): number =>
  (2 * Math.atan(Math.tan((horizontalDeg * DEG) / 2) / aspect)) / DEG;

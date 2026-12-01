import type { Vec3 } from '../math/vec3';

export type ArenaId = 'gym' | 'dome' | 'grass';

/**
 * Dome stadium shell: a round flyable floor bounded by the front of the stands, under a
 * spherical-cap roof that is `roofHeight` at the centre and `edgeHeight` at `outerRadius`.
 */
export interface DomeShape {
  flyRadius: number; // m, front face of the stands = collision wall
  outerRadius: number; // m, outer wall where the roof meets it
  roofHeight: number; // m at the centre
  edgeHeight: number; // m at outerRadius
}

/** Collision volume of a venue. World: +Y up; the long axis of the gym runs along Z. */
export interface Arena {
  id: ArenaId;
  name: string;
  halfX: number; // m, side walls / flyable limit (bounding box for the dome)
  halfZ: number;
  ceiling: number | null; // m above floor, highest point; null = open sky
  start: Vec3; // takeoff point on the floor (y = 0)
  dome?: DomeShape;
}

/** Generic dome stadium (no real venue). 156 m flyable circle, roof 65 m high at the centre. [GUESS] */
export const DOME: DomeShape = { flyRadius: 78, outerRadius: 100, roofHeight: 65, edgeHeight: 25 };

export const ARENAS: Record<ArenaId, Arena> = {
  // 100 × 50 m floor, 15 m clear height [GUESS]. Seating (3.5 m deep) lines both long walls,
  // so the flyable width is 43 m. Start 20 m from one end, facing the door wall (−Z).
  gym: { id: 'gym', name: 'Indoor gym', halfX: 21.5, halfZ: 50, ceiling: 15, start: { x: 0, y: 0, z: 30 } },
  // Start 20 m behind the centre, facing the big screen at the −Z end.
  dome: { id: 'dome', name: 'Dome stadium', halfX: DOME.flyRadius, halfZ: DOME.flyRadius, ceiling: DOME.roofHeight, start: { x: 0, y: 0, z: 20 }, dome: DOME },
  // 200 × 200 m flyable [GUESS], takeoff pad at the origin.
  grass: { id: 'grass', name: 'Open field', halfX: 100, halfZ: 100, ceiling: null, start: { x: 0, y: 0, z: 0 } },
};

/** Roof height of a dome at distance r from the centre (spherical cap through both heights). */
export function domeRoof(d: DomeShape, r: number): number {
  const h = d.roofHeight - d.edgeHeight;
  const sphere = (d.outerRadius ** 2 + h ** 2) / (2 * h);
  const rr = Math.min(r, d.outerRadius);
  return d.roofHeight - sphere + Math.sqrt(sphere ** 2 - rr ** 2);
}

/** Ceiling height above (x, z); null under open sky. */
export function ceilingAt(a: Arena, x: number, z: number): number | null {
  return a.dome ? domeRoof(a.dome, Math.hypot(x, z)) : a.ceiling;
}

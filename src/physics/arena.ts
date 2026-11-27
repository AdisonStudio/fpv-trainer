import type { Vec3 } from '../math/vec3';

export type ArenaId = 'gym' | 'grass';

/** Collision volume of a venue. World: +Y up; the long axis of the gym runs along Z. */
export interface Arena {
  id: ArenaId;
  name: string;
  halfX: number; // m, side walls / flyable limit
  halfZ: number;
  ceiling: number | null; // m above floor; null = open sky
  start: Vec3; // takeoff point on the floor (y = 0)
}

export const ARENAS: Record<ArenaId, Arena> = {
  // 100 × 50 m floor, 15 m clear height [GUESS]. Seating (3.5 m deep) lines both long walls,
  // so the flyable width is 43 m. Start 20 m from one end, facing the door wall (−Z).
  gym: { id: 'gym', name: '室內體育館', halfX: 21.5, halfZ: 50, ceiling: 15, start: { x: 0, y: 0, z: 30 } },
  // 200 × 200 m flyable [GUESS], takeoff pad at the origin.
  grass: { id: 'grass', name: '空曠草地', halfX: 100, halfZ: 100, ceiling: null, start: { x: 0, y: 0, z: 0 } },
};

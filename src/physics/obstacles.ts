import { vec3, type Vec3 } from '../math/vec3';

/**
 * Solid things in a venue. The simulator collides with them and the renderer draws them from the
 * same data, so what you see is what you hit. Positions are fixed (seeded), so flights replay alike.
 */
export type ObstacleName = 'tree' | 'balloon' | 'drum'; // shown in the crash reason
export type Obstacle =
  | { kind: 'cylinder'; center: Vec3; axis: Vec3; radius: number; halfLength: number; name: ObstacleName }
  | { kind: 'sphere'; center: Vec3; radius: number; name: ObstacleName };

export interface Tree { x: number; z: number; height: number; canopy: number; color: string }
export interface Balloon { center: Vec3; radius: number; colors: readonly string[] }
export interface Drum { center: Vec3; axis: Vec3; radius: number; height: number }

const UP = vec3(0, 1, 0);

/** Field centre landmark: a cross (十) of coloured trees 30 m apart; −Z is the way the pilot faces. */
export const CROSS_TREES: readonly Tree[] = [
  { x: 0, z: 0, height: 12, canopy: 3.5, color: '#8a8f96' }, // grey, centre
  { x: 0, z: -30, height: 12, canopy: 3.5, color: '#2f7de1' }, // blue, front
  { x: 30, z: 0, height: 12, canopy: 3.5, color: '#ff7eb6' }, // pink, right
  { x: 0, z: 30, height: 12, canopy: 3.5, color: '#e53935' }, // red, back
  { x: -30, z: 0, height: 12, canopy: 3.5, color: '#fdd835' }, // yellow, left
];

export const GRASS_START = vec3(15, 0, 45); // behind the cross, facing the 30 m gap between the grey and pink trees
const CLEAR_RADIUS = 50; // no random trees inside the central 100 m circle
const FIELD_HALF = 100;

/** Seeded generator in [0, 1). */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Tree heights vary 0.8–5× their base height (the canopy keeps its width). */
export const TREE_HEIGHT_RANGE = [0.8, 5] as const;

/** A random green: hue 85–145°, never yellow or teal, mid-dark so the trees stay trees. */
export function randomGreen(rand: () => number): string {
  const hue = 85 + rand() * 60;
  return `hsl(${hue.toFixed(0)}, ${(35 + rand() * 30).toFixed(0)}%, ${(20 + rand() * 18).toFixed(0)}%)`;
}

const heightFactor = (rand: () => number) => TREE_HEIGHT_RANGE[0] + rand() * (TREE_HEIGHT_RANGE[1] - TREE_HEIGHT_RANGE[0]);

/**
 * Seeded scatter of green trees in the field, outside the central circle and clear of the pad.
 * Positions come from `seed`; height and colour from a second sequence, so the layout stays put.
 */
function scatteredTrees(count: number, seed: number): Tree[] {
  const rand = seeded(seed);
  const look = seeded(seed + 7919);
  const out: Tree[] = [];
  for (let tries = 0; out.length < count && tries < count * 40; tries++) {
    const x = (rand() * 2 - 1) * (FIELD_HALF - 4);
    const z = (rand() * 2 - 1) * (FIELD_HALF - 4);
    const base = 6 + rand() * 7;
    rand(); // was the two-colour pick; kept so the positions do not move
    const tree = { x, z, height: base * heightFactor(look), canopy: base * 0.28, color: randomGreen(look) };
    if (Math.hypot(x, z) < CLEAR_RADIUS) continue;
    if (Math.hypot(x - GRASS_START.x, z - GRASS_START.z) < 20) continue; // keep the pad and LOS spot open
    if (out.some((t) => Math.hypot(t.x - x, t.z - z) < 8)) continue;
    out.push(tree);
  }
  return out;
}
export const FIELD_TREES: readonly Tree[] = scatteredTrees(45, 20261201);

/** Hot-air balloons: envelope radius ≥ 10 m, total height > 20 m, bottom more than 50 m up. */
export const BALLOONS: readonly Balloon[] = [
  { center: vec3(-60, 72, -45), radius: 12, colors: ['#e53935', '#fdd835'] },
  { center: vec3(55, 88, -70), radius: 11, colors: ['#2f7de1', '#ffffff'] },
  { center: vec3(70, 70, 35), radius: 10, colors: ['#8e3fc0', '#ff9800'] },
  { center: vec3(-45, 100, 65), radius: 14, colors: ['#00a86b', '#ffffff', '#e53935'] },
];
export const BASKET = { size: 2.2, drop: 4 } as const; // m below the envelope

/** Dome stadium drums: radius 5 m, 3 m tall, 20 m in from the stands; one standing, one lying. */
export const DRUMS: readonly Drum[] = [
  { center: vec3(41, 1.5, -41), axis: UP, radius: 5, height: 3 },
  { center: vec3(-41, 5, -41), axis: vec3(Math.SQRT1_2, 0, Math.SQRT1_2), radius: 5, height: 3 },
];

const treeObstacles = (t: Tree): Obstacle[] => [
  { kind: 'cylinder', center: vec3(t.x, t.height * 0.15, t.z), axis: UP, radius: 0.35, halfLength: t.height * 0.15, name: 'tree' },
  { kind: 'cylinder', center: vec3(t.x, t.height * 0.6, t.z), axis: UP, radius: t.canopy, halfLength: t.height * 0.4, name: 'tree' },
];

export const GRASS_OBSTACLES: readonly Obstacle[] = [
  ...[...CROSS_TREES, ...FIELD_TREES].flatMap(treeObstacles),
  ...BALLOONS.map((b): Obstacle => ({ kind: 'sphere', center: b.center, radius: b.radius, name: 'balloon' })),
];

export const DOME_OBSTACLES: readonly Obstacle[] = DRUMS.map((d) => ({
  kind: 'cylinder', center: d.center, axis: d.axis, radius: d.radius, halfLength: d.height / 2, name: 'drum',
}));

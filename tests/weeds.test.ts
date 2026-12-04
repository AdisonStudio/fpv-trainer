import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { nearestCopy, WeedField, WEEDS } from '../src/render/weeds';

/** Ground positions (x, z) of the weeds currently drawn. */
function shown(f: WeedField): string[] {
  const m = new THREE.Matrix4();
  const out: string[] = [];
  for (let i = 0; i < f.mesh.count; i++) {
    f.mesh.getMatrixAt(i, m);
    const e = m.elements; // a hidden weed has zero scale (decompose would report 1)
    if (Math.hypot(e[0]!, e[1]!, e[2]!) > 0) out.push(`${e[12]!.toFixed(3)},${e[14]!.toFixed(3)}`);
  }
  return out;
}

describe('weeds around the craft', () => {
  it('a pattern point maps to the copy within half a tile of the centre', () => {
    expect(nearestCopy(10, 0)).toBeCloseTo(10);
    expect(nearestCopy(90, 0)).toBeCloseTo(-10);
    expect(nearestCopy(10, 230)).toBeCloseTo(210);
  });

  it('only weeds within the radius are drawn, none on the launch pad', () => {
    const pad = { x: 15, z: 45 };
    const f = new WeedField(pad);
    f.follow({ x: 15, z: 45 });
    const pts = shown(f).map((k) => k.split(',').map(Number) as [number, number]);
    expect(pts.length).toBeGreaterThan(WEEDS.count * 0.6); // ~π/4 of the tile
    for (const [x, z] of pts) {
      expect(Math.hypot(x - 15, z - 45)).toBeLessThanOrEqual(WEEDS.radius + 1e-9);
      expect(Math.hypot(x - pad.x, z - pad.z)).toBeGreaterThanOrEqual(WEEDS.clear);
    }
  });

  it('weeds stay put on the ground as the craft flies on; far ones appear ahead', () => {
    const f = new WeedField({ x: 1000, z: 1000 });
    f.follow({ x: 0, z: 0 });
    const before = new Set(shown(f));
    f.follow({ x: 20, z: 0 });
    const after = shown(f);
    const kept = after.filter((k) => before.has(k));
    expect(kept.length).toBeGreaterThan(after.length * 0.5); // the overlap is the same weeds at the same spots
    expect(after.some((k) => Number(k.split(',')[0]) > WEEDS.radius)).toBe(true);
  });
});

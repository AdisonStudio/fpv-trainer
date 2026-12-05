import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildTrees, mixedShape } from '../src/render/tree-meshes';
import { CROSS_TREES, FIELD_TREES, GRASS_OBSTACLES } from '../src/physics/obstacles';

/** World-space box of every instance of `mesh`. */
function boxes(mesh: THREE.InstancedMesh): THREE.Box3[] {
  mesh.geometry.computeBoundingBox();
  const m = new THREE.Matrix4();
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, m);
    return mesh.geometry.boundingBox!.clone().applyMatrix4(m);
  });
}

describe('trees as drawn', () => {
  const group = buildTrees(FIELD_TREES);
  const meshes = group.children as THREE.InstancedMesh[];

  it('every field tree gets a trunk and one crown; both kinds appear', () => {
    const trunks = meshes.find((o) => o.name === 'trunks')!;
    expect(trunks.count).toBe(FIELD_TREES.length);
    const crowns = meshes.filter((o) => o.name !== 'trunks');
    expect(crowns.map((c) => c.name).sort()).toEqual(['broadleaf', 'conifer']);
    expect(crowns.reduce((n, c) => n + c.count, 0)).toBe(FIELD_TREES.length);
    const conifers = FIELD_TREES.filter((t) => mixedShape(t) === 'conifer').length;
    expect(conifers / FIELD_TREES.length).toBeGreaterThan(0.25);
    expect(conifers / FIELD_TREES.length).toBeLessThan(0.75);
  });

  it('what you see is what you hit: each crown sits inside its tree’s collision canopy', () => {
    const canopies = GRASS_OBSTACLES.filter((o) => o.kind === 'cylinder' && o.radius > 0.35);
    for (const crown of meshes.filter((o) => o.name !== 'trunks')) {
      for (const box of boxes(crown)) {
        const centre = box.getCenter(new THREE.Vector3());
        const c = canopies.find((o) => Math.hypot(o.center.x - centre.x, o.center.z - centre.z) < 1)!;
        expect(c).toBeDefined();
        if (c.kind !== 'cylinder') continue;
        const reach = Math.max(...[box.min, box.max].flatMap((p) => [Math.abs(p.x - c.center.x), Math.abs(p.z - c.center.z)]));
        expect(reach).toBeLessThanOrEqual(c.radius * Math.SQRT2 + 1e-4); // a rotated crown's box corners; the crown itself is round
        expect(box.min.y).toBeGreaterThanOrEqual(c.center.y - c.halfLength - 1e-4);
        expect(box.max.y).toBeLessThanOrEqual(c.center.y + c.halfLength + 1e-4);
      }
    }
  });

  it('the crown geometry stays within the unit cylinder (radius 1, 0.2–1 high)', () => {
    for (const crown of meshes.filter((o) => o.name !== 'trunks')) {
      const pos = crown.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        expect(Math.hypot(pos.getX(i), pos.getZ(i))).toBeLessThanOrEqual(1 + 1e-6);
        expect(pos.getY(i)).toBeGreaterThanOrEqual(0.2 - 1e-6);
        expect(pos.getY(i)).toBeLessThanOrEqual(1 + 1e-6);
      }
    }
  });

  it('the coloured cross trees can all be drawn as conifers', () => {
    const cross = buildTrees(CROSS_TREES, () => 'conifer').children.map((o) => o.name);
    expect(cross).toEqual(['trunks', 'conifer']);
  });
});

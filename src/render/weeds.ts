import * as THREE from 'three';
import { seeded } from '../physics/obstacles';

/** Random weed clumps on the open field (scenery only, no collision). */
export const WEEDS = {
  count: 8000,
  half: 120, // m, scattered over ±half in X and Z
  clear: 2.5, // m kept clear around the launch pad
  height: 0.3, // m, a clump at size 1
  sizeRange: [0.6, 1.5] as const,
} as const;

/** Three thin blades crossed at 60°; normals point up so the clump shades like the ground around it. */
function clumpGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const w = WEEDS.height * 0.35;
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3;
    const [cx, cz] = [Math.cos(a) * (w / 2), Math.sin(a) * (w / 2)];
    const lean = (k - 1) * 0.04;
    pos.push(-cx, 0, -cz, cx, 0, cz, lean, WEEDS.height, -lean);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: pos.length / 3 }, () => [0, 1, 0]).flat(), 3));
  return g;
}

/** Weed clumps of random green (hue 75–140°) and size 0.6–1.5×, seeded so every load looks the same. */
export function buildWeeds(pad: { x: number; z: number }): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(clumpGeometry(), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), WEEDS.count);
  const rand = seeded(20261204);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();
  const [lo, hi] = WEEDS.sizeRange;
  for (let i = 0; i < WEEDS.count; i++) {
    let x = 0;
    let z = 0;
    do {
      x = (rand() * 2 - 1) * WEEDS.half;
      z = (rand() * 2 - 1) * WEEDS.half;
    } while (Math.hypot(x - pad.x, z - pad.z) < WEEDS.clear);
    const s = lo + rand() * (hi - lo);
    q.setFromAxisAngle(up, rand() * Math.PI * 2);
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s)));
    mesh.setColorAt(i, color.setHSL((75 + rand() * 65) / 360, 0.35 + rand() * 0.3, 0.3 + rand() * 0.2, THREE.SRGBColorSpace));
  }
  mesh.userData.shadow = 'receive'; // thousands of tiny clumps: not worth a shadow each
  return mesh;
}

import * as THREE from 'three';
import type { FlightSample } from '../sim/sample';
import { DRONE_LAYER } from './drone-mesh';

const EVERY_MS = 200;
const MAX_MARKS = 600;

/** Stroboscopic attitude markers every 0.2 s: a flat plate with a red nose (instanced, cheap). */
export class StrobeView {
  readonly group = new THREE.Group();
  private readonly plate = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.02, 0.2), new THREE.MeshBasicMaterial({ color: '#cfd8dc', transparent: true, opacity: 0.35, depthWrite: false }), MAX_MARKS);
  private readonly nose = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.03, 0.06), new THREE.MeshBasicMaterial({ color: '#e53935', transparent: true, opacity: 0.6, depthWrite: false }), MAX_MARKS);
  private readonly m = new THREE.Matrix4();
  private readonly offset = new THREE.Matrix4().makeTranslation(0, 0, -0.12);
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor() {
    for (const mesh of [this.plate, this.nose]) {
      mesh.frustumCulled = false;
      mesh.layers.set(DRONE_LAYER);
      this.group.add(mesh);
    }
  }

  update(samples: readonly FlightSample[], visible: boolean, scale: number): void {
    this.group.visible = visible;
    if (!visible) return;
    let n = 0;
    let next = -Infinity;
    for (const smp of samples) {
      if (smp.t < next || n >= MAX_MARKS) continue;
      next = smp.t + EVERY_MS;
      const { pos, q } = smp.state;
      this.m.compose(this.p.set(pos.x, pos.y, pos.z), this.q.set(q.x, q.y, q.z, q.w), this.s.setScalar(scale));
      this.plate.setMatrixAt(n, this.m);
      this.nose.setMatrixAt(n, this.m.multiply(this.offset));
      n++;
    }
    for (const mesh of [this.plate, this.nose]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

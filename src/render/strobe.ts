import * as THREE from 'three';
import type { FlightSample } from '../sim/sample';
import { buildDrone } from './drone-mesh';
import { PoseInstances } from './pose-instances';

const EVERY_MS = 200;
const MAX_MARKS = 600;
const DISC_RADIUS_M = 0.13; // × drone display scale, about the frame's half span
const AXIS_LENGTH_M = 0.3;
const GHOST_OPACITY = 0.3;

/** Light-grey see-through disc in the craft's plane: the cheap marker. */
function disc(): THREE.Mesh {
  const geometry = new THREE.CircleGeometry(DISC_RADIUS_M, 32).applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: '#d8dce0', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
}

/** White line along the craft's up axis: the thrust direction, like the white thrust arrows. */
function axis(): THREE.Mesh {
  const geometry = new THREE.CylinderGeometry(0.004, 0.004, AXIS_LENGTH_M, 6).applyMatrix4(new THREE.Matrix4().makeTranslation(0, AXIS_LENGTH_M / 2, 0));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: '#ffffff' }));
}

/** The craft's own parts and colours, made see-through. */
function ghostMaterial(m: THREE.Mesh): THREE.Material {
  const src = m.material as THREE.MeshBasicMaterial;
  return new THREE.MeshBasicMaterial({ color: src.color, transparent: true, opacity: Math.min(src.opacity, GHOST_OPACITY), side: THREE.DoubleSide, depthWrite: false });
}

/**
 * Attitude markers every 0.2 s, each with a white thrust-axis line: a see-through copy of the
 * craft, or (`lite`, for slower machines) a light-grey disc in the craft's plane.
 */
export class StrobeView {
  readonly group = new THREE.Group();
  private readonly ghosts = new PoseInstances(buildDrone(), MAX_MARKS, ghostMaterial);
  private readonly discs = new PoseInstances(disc(), MAX_MARKS, (m) => m.material as THREE.Material);
  private readonly axes = new PoseInstances(axis(), MAX_MARKS, (m) => m.material as THREE.Material);
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor() {
    this.group.add(this.ghosts.group, this.discs.group, this.axes.group);
  }

  update(samples: readonly FlightSample[], visible: boolean, lite: boolean, scale: number): void {
    this.group.visible = visible;
    if (!visible) return;
    const marker = lite ? this.discs : this.ghosts;
    this.ghosts.group.visible = !lite;
    this.discs.group.visible = lite;
    let n = 0;
    let next = -Infinity;
    for (const smp of samples) {
      if (smp.t < next || n >= MAX_MARKS) continue;
      next = smp.t + EVERY_MS;
      const { pos, q } = smp.state;
      this.m.compose(this.p.set(pos.x, pos.y, pos.z), this.q.set(q.x, q.y, q.z, q.w), this.s.setScalar(scale));
      marker.set(n, this.m);
      this.axes.set(n, this.m);
      n++;
    }
    marker.show(n);
    this.axes.show(n);
  }
}

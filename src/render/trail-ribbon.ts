import * as THREE from 'three';
import { DEFAULT_DRONE } from '../config/drone';
import { rotate } from '../math/quat';
import { cross, dot, sub, vec3 } from '../math/vec3';
import type { FlightSample } from '../sim/sample';
import { DRONE_LAYER } from './drone-mesh';
import { trailColor, type TrailColorBy } from './trail-color';

const MAX_POINTS = 16_000;
const HALF_WIDTH_M = 0.12; // × drone display scale
export const BELLY_COLOR = '#7b3fa0'; // seen when looking at the craft's underside (e.g. inverted from a side view)

/** Which body axis the ribbon spans: 'x' left–right (shows roll), 'z' nose (shows pitch in a side view). */
export type RibbonAxis = 'x' | 'z';
const AXIS = { x: vec3(1, 0, 0), z: vec3(0, 0, -1) } as const;

/**
 * Ribbon trail: spans one body axis at every sample, so it twists with the attitude. The front
 * face is the craft's top (coloured by the chosen variable); the back face is the belly
 * (purple), so an inverted stretch shows up at a glance.
 */
export class RibbonView {
  readonly group = new THREE.Group();
  private readonly positions = new Float32Array(MAX_POINTS * 2 * 3);
  private readonly colors = new Float32Array(MAX_POINTS * 2 * 3);
  private readonly index = new Uint32Array((MAX_POINTS - 1) * 6);
  private readonly geometry = new THREE.BufferGeometry();
  private readonly color = new THREE.Color();
  private first: FlightSample | null = null;
  private count = 0;
  private key = '';

  constructor() {
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setIndex(new THREE.BufferAttribute(this.index, 1));
    const top = new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide, transparent: true, opacity: 0.85 }));
    const belly = new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({ color: BELLY_COLOR, side: THREE.BackSide, transparent: true, opacity: 0.85 }));
    for (const m of [top, belly]) {
      m.frustumCulled = false;
      m.layers.set(DRONE_LAYER);
      this.group.add(m);
    }
  }

  private axis: RibbonAxis = 'z';

  update(samples: readonly FlightSample[], scale: number, colorBy: TrailColorBy, axis: RibbonAxis): void {
    this.axis = axis;
    const n = Math.min(samples.length, MAX_POINTS);
    const key = `${colorBy}:${scale}:${axis}`;
    if (samples[0] !== this.first || n < this.count || key !== this.key) this.count = 0;
    this.first = samples[0] ?? null;
    this.key = key;
    const w = HALF_WIDTH_M * scale;
    for (let i = this.count; i < n; i++) {
      const s = samples[i]!;
      const r = rotate(s.state.q, AXIS[axis]);
      const p = s.state.pos;
      this.positions.set([p.x - r.x * w, p.y - r.y * w, p.z - r.z * w, p.x + r.x * w, p.y + r.y * w, p.z + r.z * w], i * 6);
      trailColor(s, colorBy, DEFAULT_DRONE, this.color);
      this.colors.set([this.color.r, this.color.g, this.color.b, this.color.r, this.color.g, this.color.b], i * 6);
      if (i > 0) this.writeSegment(i, samples[i - 1]!, s);
    }
    if (n !== this.count) {
      this.geometry.attributes.position!.needsUpdate = true;
      this.geometry.attributes.color!.needsUpdate = true;
      this.geometry.index!.needsUpdate = true;
    }
    this.count = n;
    this.geometry.setDrawRange(0, Math.max(0, n - 1) * 6);
  }

  /** Two triangles between samples i−1 and i, wound so the front face is the craft's top. */
  private writeSegment(i: number, a: FlightSample, b: FlightSample): void {
    const l0 = (i - 1) * 2;
    const r0 = l0 + 1;
    const l1 = i * 2;
    const r1 = l1 + 1;
    const right = rotate(b.state.q, AXIS[this.axis]);
    const up = rotate(b.state.q, vec3(0, 1, 0));
    const travel = sub(b.state.pos, a.state.pos);
    const topFacing = dot(cross(right, travel), up) >= 0; // winding l0→r0→l1 faces right × travel
    this.index.set(topFacing ? [l0, r0, l1, r0, r1, l1] : [l0, l1, r0, r0, l1, r1], (i - 1) * 6);
  }
}

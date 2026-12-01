import * as THREE from 'three';
import { rotate } from '../math/quat';
import { cross, dot, sub, vec3 } from '../math/vec3';
import type { FlightSample } from '../sim/sample';
import { DRONE_LAYER } from './drone-mesh';

const MAX_POINTS = 16_000;
const HALF_WIDTH_M = 0.12; // × drone display scale
/** Navigation-light convention: top cyan, belly purple, left edge red, right edge green. */
export const RIBBON_COLOR = { top: '#00e5ff', belly: '#8e3fc0', left: '#ff1744', right: '#00e676' } as const;

/**
 * Flat ribbon in the craft's own plane (spans the left–right axis) at every sample. Its top
 * face is cyan and its belly purple, so inverted stretches stand out; the red left and green
 * right edges show when the craft rolls or flips over (they swap sides).
 */
export class RibbonView {
  readonly group = new THREE.Group();
  private readonly positions = new Float32Array(MAX_POINTS * 2 * 3);
  private readonly leftEdge = new Float32Array(MAX_POINTS * 3);
  private readonly rightEdge = new Float32Array(MAX_POINTS * 3);
  private readonly index = new Uint32Array((MAX_POINTS - 1) * 6);
  private readonly faces = new THREE.BufferGeometry();
  private readonly edges = [new THREE.BufferGeometry(), new THREE.BufferGeometry()] as const;
  private first: FlightSample | null = null;
  private count = 0;
  private scale = 0;

  constructor() {
    this.faces.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.faces.setIndex(new THREE.BufferAttribute(this.index, 1));
    this.edges[0].setAttribute('position', new THREE.BufferAttribute(this.leftEdge, 3));
    this.edges[1].setAttribute('position', new THREE.BufferAttribute(this.rightEdge, 3));
    const face = (color: string, side: THREE.Side) => new THREE.Mesh(this.faces, new THREE.MeshBasicMaterial({ color, side, transparent: true, opacity: 0.55, depthWrite: false }));
    const edge = (g: THREE.BufferGeometry, color: string) => new THREE.Line(g, new THREE.LineBasicMaterial({ color }));
    for (const o of [face(RIBBON_COLOR.top, THREE.FrontSide), face(RIBBON_COLOR.belly, THREE.BackSide), edge(this.edges[0], RIBBON_COLOR.left), edge(this.edges[1], RIBBON_COLOR.right)]) {
      o.frustumCulled = false;
      o.layers.set(DRONE_LAYER);
      this.group.add(o);
    }
  }

  update(samples: readonly FlightSample[], scale: number): void {
    const n = Math.min(samples.length, MAX_POINTS);
    if (samples[0] !== this.first || n < this.count || scale !== this.scale) this.count = 0;
    this.first = samples[0] ?? null;
    this.scale = scale;
    const w = HALF_WIDTH_M * scale;
    for (let i = this.count; i < n; i++) {
      const s = samples[i]!;
      const r = rotate(s.state.q, vec3(1, 0, 0));
      const p = s.state.pos;
      const left = [p.x - r.x * w, p.y - r.y * w, p.z - r.z * w];
      const right = [p.x + r.x * w, p.y + r.y * w, p.z + r.z * w];
      this.positions.set([...left, ...right], i * 6);
      this.leftEdge.set(left, i * 3);
      this.rightEdge.set(right, i * 3);
      if (i > 0) this.writeSegment(i, samples[i - 1]!, s);
    }
    if (n !== this.count) {
      this.faces.attributes.position!.needsUpdate = true;
      this.faces.index!.needsUpdate = true;
      for (const g of this.edges) g.attributes.position!.needsUpdate = true;
    }
    this.count = n;
    this.faces.setDrawRange(0, Math.max(0, n - 1) * 6);
    for (const g of this.edges) g.setDrawRange(0, n);
  }

  /** Two triangles between samples i−1 and i, wound so the front (cyan) face is the craft's top. */
  private writeSegment(i: number, a: FlightSample, b: FlightSample): void {
    const l0 = (i - 1) * 2;
    const r0 = l0 + 1;
    const l1 = i * 2;
    const r1 = l1 + 1;
    const right = rotate(b.state.q, vec3(1, 0, 0));
    const up = rotate(b.state.q, vec3(0, 1, 0));
    const topFacing = dot(cross(right, sub(b.state.pos, a.state.pos)), up) >= 0; // winding l0→r0→l1 faces right × travel
    this.index.set(topFacing ? [l0, r0, l1, r0, r1, l1] : [l0, l1, r0, r0, l1, r1], (i - 1) * 6);
  }
}

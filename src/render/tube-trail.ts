import * as THREE from 'three';
import { add, cross, dot, length, scale, sub, vec3, type Vec3 } from '../math/vec3';

const UP = vec3(0, 1, 0);
const unit = (v: Vec3) => scale(v, 1 / length(v));

/**
 * A tube along a growing list of points, built incrementally: each new point adds one ring and
 * only that part is uploaded. Ring orientation uses parallel transport, so the tube does not twist.
 */
export class TubeTrail {
  readonly mesh: THREE.Mesh;
  private readonly positions: Float32Array;
  private readonly normals: Float32Array;
  private readonly colors: Float32Array;
  private readonly index: Uint32Array;
  private readonly geometry = new THREE.BufferGeometry();
  private count = 0;
  private key = '';
  private prev: { p: Vec3; t: Vec3; n: Vec3 } | null = null;

  constructor(private readonly sides: number, material: THREE.Material, private readonly maxPoints = 16_000) {
    this.positions = new Float32Array(maxPoints * sides * 3);
    this.normals = new Float32Array(maxPoints * sides * 3);
    this.colors = new Float32Array(maxPoints * sides * 3);
    this.index = new Uint32Array((maxPoints - 1) * sides * 6);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setIndex(new THREE.BufferAttribute(this.index, 1));
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
  }

  /**
   * `n` points from `point(i)`; `key` changes (new recording, colour or size) rebuild from scratch.
   * `radius` may depend on the vertex direction (e.g. a wider arc on one side).
   * `color(i, dir, out)` fills a per-vertex colour (dir = outward direction of that vertex) when the
   * material uses vertex colours.
   */
  update(n: number, point: (i: number) => Vec3, radius: number | ((i: number, dir: Vec3) => number), key: string, color?: (i: number, dir: Vec3, out: THREE.Color) => void): void {
    n = Math.min(n, this.maxPoints);
    if (key !== this.key || n < this.count) {
      this.count = 0;
      this.prev = null;
      this.key = key;
    }
    const from = this.count;
    const c = new THREE.Color(1, 1, 1);
    for (let i = from; i < n; i++) {
      const p = point(i);
      const ring = this.frame(p);
      for (let k = 0; k < this.sides; k++) {
        const a = (k / this.sides) * Math.PI * 2;
        const dir = add(scale(ring.n, Math.cos(a)), scale(ring.b, Math.sin(a)));
        color?.(i, dir, c);
        const r = typeof radius === 'number' ? radius : radius(i, dir);
        const o = (i * this.sides + k) * 3;
        this.positions.set([p.x + dir.x * r, p.y + dir.y * r, p.z + dir.z * r], o);
        this.normals.set([dir.x, dir.y, dir.z], o);
        this.colors.set([c.r, c.g, c.b], o);
        if (i > 0) {
          const a0 = (i - 1) * this.sides + k;
          const b0 = (i - 1) * this.sides + ((k + 1) % this.sides);
          this.index.set([a0, b0, a0 + this.sides, b0, b0 + this.sides, a0 + this.sides], ((i - 1) * this.sides + k) * 6);
        }
      }
    }
    if (n > from) {
      for (const name of ['position', 'normal', 'color'] as const) {
        const attr = this.geometry.attributes[name] as THREE.BufferAttribute;
        attr.clearUpdateRanges();
        attr.addUpdateRange(from * this.sides * 3, (n - from) * this.sides * 3);
        attr.needsUpdate = true;
      }
      const idx = this.geometry.index!;
      idx.clearUpdateRanges();
      const start = Math.max(0, from - 1) * this.sides * 6;
      idx.addUpdateRange(start, Math.max(0, n - 1) * this.sides * 6 - start);
      idx.needsUpdate = true;
    }
    this.count = n;
    this.geometry.setDrawRange(0, Math.max(0, n - 1) * this.sides * 6);
  }

  /** Tangent from the last point; normal carried over from the previous ring (parallel transport). */
  private frame(p: Vec3): { n: Vec3; b: Vec3 } {
    const step = this.prev ? sub(p, this.prev.p) : vec3();
    const t = length(step) > 1e-5 ? unit(step) : this.prev?.t ?? UP; // hovering: keep the last direction
    let n = this.prev ? sub(this.prev.n, scale(t, dot(this.prev.n, t))) : cross(t, Math.abs(t.y) < 0.9 ? UP : vec3(1, 0, 0));
    if (length(n) < 1e-6) n = cross(t, Math.abs(t.y) < 0.9 ? UP : vec3(1, 0, 0));
    n = unit(n);
    this.prev = { p, t, n };
    return { n, b: cross(t, n) };
  }
}

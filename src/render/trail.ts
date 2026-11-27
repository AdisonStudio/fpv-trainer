import * as THREE from 'three';
import type { FlightSample } from '../sim/sample';
import { DRONE_LAYER } from './drone-mesh';

/** Trail colour per phase (spec: 依階段分色). Shared with the timeline legend. */
export const PHASE_COLOR: Record<string, string> = {
  free: '#4fc3f7', held: '#9e9e9e', prep: '#66bb6a', entry: '#ffb74d', rotate: '#ef5350', recover: '#ab47bc', done: '#26a69a', failed: '#ff1744',
};
const MAX_POINTS = 16_000; // > 120 s at the 8 ms recording spacing

function marker(color: string): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ color }));
  m.layers.set(DRONE_LAYER);
  return m;
}

/** Flight path with start (green) and end (red) markers; external views only. */
export class TrailView {
  readonly group = new THREE.Group();
  private readonly positions = new Float32Array(MAX_POINTS * 3);
  private readonly colors = new Float32Array(MAX_POINTS * 3);
  private readonly geometry = new THREE.BufferGeometry();
  private readonly start = marker('#66bb6a');
  private readonly end = marker('#ef5350');
  private first: FlightSample | null = null;
  private count = 0;
  private readonly color = new THREE.Color();

  constructor() {
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    const line = new THREE.Line(this.geometry, new THREE.LineBasicMaterial({ vertexColors: true }));
    line.frustumCulled = false;
    line.layers.set(DRONE_LAYER);
    this.group.add(line, this.start, this.end);
  }

  /** `samples` up to the displayed time; `ended` shows the end marker on the last point. */
  update(samples: readonly FlightSample[], ended: boolean, scale: number): void {
    const n = Math.min(samples.length, MAX_POINTS);
    if (samples[0] !== this.first || n < this.count) this.count = 0; // different recording or rewound
    for (let i = this.count; i < n; i++) {
      const s = samples[i]!;
      this.positions.set([s.state.pos.x, s.state.pos.y, s.state.pos.z], i * 3);
      this.color.set(PHASE_COLOR[s.phase] ?? PHASE_COLOR.free!);
      this.colors.set([this.color.r, this.color.g, this.color.b], i * 3);
    }
    if (n !== this.count) {
      this.geometry.attributes.position!.needsUpdate = true;
      this.geometry.attributes.color!.needsUpdate = true;
    }
    this.first = samples[0] ?? null;
    this.count = n;
    this.geometry.setDrawRange(0, n);
    const a = samples[0];
    const b = samples[n - 1];
    this.start.visible = !!a;
    this.end.visible = ended && !!b;
    if (a) this.start.position.set(a.state.pos.x, a.state.pos.y, a.state.pos.z);
    if (b) this.end.position.set(b.state.pos.x, b.state.pos.y, b.state.pos.z);
    this.start.scale.setScalar(scale);
    this.end.scale.setScalar(scale);
  }
}

import * as THREE from 'three';
import { DEFAULT_DRONE } from '../config/drone';
import { rotate } from '../math/quat';
import { dot, vec3, type Vec3 } from '../math/vec3';
import { HEADING_COLOR } from './heading-ticks';
import type { FlightSample } from '../sim/sample';
import { DRONE_LAYER } from './drone-mesh';
import { trailColor, type TrailColorBy } from './trail-color';
import { TubeTrail } from './tube-trail';

export { PHASE_COLOR } from './trail-color';

const PIPE_RADIUS_M = 0.0175; // × drone display scale: thin, so it does not crowd a flip
const NOSE_RADIUS_M = 0.035; // the yellow nose arc stands out at the old, wider radius
const NOSE_QUARTER = Math.SQRT1_2; // within ±45° of the nose = the front quarter of the pipe
const NOSE = new THREE.Color(HEADING_COLOR);
const MARKER_RADIUS_M = 0.12;

/** Flat, see-through disc marking the start (green) or end (red); it never hides the craft. */
function marker(color: string): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CircleGeometry(MARKER_RADIUS_M, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; // lies flat
  m.layers.set(DRONE_LAYER);
  return m;
}

/**
 * Centre of the flight path as a shaded pipe (coloured by the chosen variable) plus start/end discs.
 * The quarter facing the craft's nose is a wider yellow arc, so the heading shows without arrows.
 */
export class TrailView {
  readonly group = new THREE.Group();
  private readonly pipe = new TubeTrail(24, new THREE.MeshLambertMaterial({ vertexColors: true }));
  private readonly start = marker('#66bb6a');
  private readonly end = marker('#ef5350');
  private first: FlightSample | null = null;
  private generation = 0;

  constructor() {
    this.pipe.mesh.layers.set(DRONE_LAYER);
    this.group.add(this.pipe.mesh, this.start, this.end);
  }

  update(samples: readonly FlightSample[], ended: boolean, scale: number, colorBy: TrailColorBy): void {
    if (samples[0] !== this.first) this.generation++; // a different recording: rebuild
    this.first = samples[0] ?? null;
    const front = (i: number, dir: Vec3) => dot(dir, rotate(samples[i]!.state.q, vec3(0, 0, -1))) > NOSE_QUARTER;
    this.pipe.update(samples.length, (i) => samples[i]!.state.pos, (i, dir) => (front(i, dir) ? NOSE_RADIUS_M : PIPE_RADIUS_M) * scale,
      `${this.generation}:${colorBy}:${scale}`,
      (i, dir, out) => (front(i, dir) ? out.copy(NOSE) : trailColor(samples[i]!, colorBy, DEFAULT_DRONE, out)));
    const a = samples[0];
    const b = samples[samples.length - 1];
    this.start.visible = !!a;
    this.end.visible = ended && !!b;
    if (a) this.start.position.set(a.state.pos.x, a.state.pos.y, a.state.pos.z);
    if (b) this.end.position.set(b.state.pos.x, b.state.pos.y, b.state.pos.z);
    this.start.scale.setScalar(scale);
    this.end.scale.setScalar(scale);
  }
}

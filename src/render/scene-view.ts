import * as THREE from 'three';
import type { ArenaId, Arena } from '../physics/arena';
import type { FlightSample } from '../sim/sample';
import { buildGrass } from './arena-grass';
import { buildGym } from './arena-gym';
import { externalPose, gogglePose, HeadingTracker, verticalFov, type RigSettings } from './camera-rig';
import { buildDrone, DRONE_LAYER } from './drone-mesh';

export interface GoggleSettings {
  uptiltDeg: number; // 0..60
  fovDeg: number; // horizontal
}

const BACKGROUND: Record<ArenaId, string> = { gym: '#2a2d33', grass: '#a9cde8' };

function renderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  let r: THREE.WebGLRenderer;
  try {
    r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (error) {
    throw new Error(`無法建立 WebGL（${error instanceof Error ? error.message : String(error)}）。請確認瀏覽器已開啟硬體加速。`);
  }
  r.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}

function fit(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera): number {
  const c = r.domElement;
  const w = c.clientWidth;
  const h = c.clientHeight;
  const size = r.getSize(new THREE.Vector2());
  if (w > 0 && h > 0 && (size.x !== w || size.y !== h)) r.setSize(w, h, false);
  return h > 0 ? w / h : 1;
}

/** Both viewports render the same scene from the same FlightSample. */
export class SceneView {
  private readonly ext: THREE.WebGLRenderer;
  private readonly goggle: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly arenas: Record<ArenaId, THREE.Group>;
  private readonly drone = buildDrone();
  private readonly extCam = new THREE.PerspectiveCamera(50, 1, 0.05, 2000);
  private readonly gogCam = new THREE.PerspectiveCamera(90, 4 / 3, 0.02, 2000);
  private readonly heading = new HeadingTracker();

  constructor(extCanvas: HTMLCanvasElement, goggleCanvas: HTMLCanvasElement) {
    this.ext = renderer(extCanvas);
    this.goggle = renderer(goggleCanvas);
    this.arenas = { gym: buildGym(), grass: buildGrass() };
    this.scene.add(this.arenas.gym, this.arenas.grass, this.drone);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#9a9a9a', 1.6), new THREE.AmbientLight('#ffffff', 0.9));
    const sun = new THREE.DirectionalLight('#ffffff', 1.4);
    sun.position.set(30, 80, 20);
    this.scene.add(sun);
    this.extCam.layers.enable(DRONE_LAYER);
    this.gogCam.layers.disable(DRONE_LAYER);
    this.setArena('gym');
  }

  setArena(id: ArenaId): void {
    for (const [key, group] of Object.entries(this.arenas)) group.visible = key === id;
    this.scene.background = new THREE.Color(BACKGROUND[id]);
    this.scene.fog = id === 'grass' ? new THREE.Fog(BACKGROUND.grass, 250, 700) : null;
    this.heading.reset();
  }

  /** Display-only scale (1–4×); collision and physics are unchanged. */
  setDroneScale(scale: number): void {
    this.drone.scale.setScalar(scale);
  }

  render(sample: FlightSample, rig: RigSettings, goggle: GoggleSettings, arena: Arena): void {
    const { pos, q } = sample.state;
    this.drone.position.set(pos.x, pos.y, pos.z);
    this.drone.quaternion.set(q.x, q.y, q.z, q.w);

    const pose = externalPose(pos, this.heading.update(q), rig, arena);
    this.extCam.position.set(pose.position.x, pose.position.y, pose.position.z);
    this.extCam.lookAt(pose.target.x, pose.target.y, pose.target.z);
    this.extCam.aspect = fit(this.ext, this.extCam);
    this.extCam.updateProjectionMatrix();
    this.ext.render(this.scene, this.extCam);

    const g = gogglePose(pos, q, goggle.uptiltDeg);
    this.gogCam.position.set(g.position.x, g.position.y, g.position.z);
    this.gogCam.quaternion.set(g.q.x, g.q.y, g.q.z, g.q.w);
    const aspect = fit(this.goggle, this.gogCam);
    this.gogCam.aspect = aspect;
    this.gogCam.fov = verticalFov(goggle.fovDeg, aspect);
    this.gogCam.updateProjectionMatrix();
    this.goggle.render(this.scene, this.gogCam);
  }
}

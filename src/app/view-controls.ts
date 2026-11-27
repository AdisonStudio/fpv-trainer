import { DEFAULT_DRONE } from '../config/drone';
import { ARENAS, type ArenaId } from '../physics/arena';
import { DEFAULT_RIG, EXTERNAL_VIEWS, VIEW_LABEL, ZOOM_RANGE, type RigSettings } from '../render/camera-rig';
import type { GoggleSettings } from '../render/scene-view';
import { byId, h } from '../ui/dom';

export interface ViewSettings {
  rig: RigSettings;
  goggle: GoggleSettings;
  droneScale: number;
}

export interface ViewCallbacks {
  onArena(id: ArenaId): void;
  onDroneScale(scale: number): void;
  onReset(): void;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Wires the camera/goggle/arena controls. Changing them never touches simulation state. */
export function createViewControls(cb: ViewCallbacks): ViewSettings {
  const settings: ViewSettings = {
    rig: { ...DEFAULT_RIG },
    goggle: { uptiltDeg: DEFAULT_DRONE.cameraUptiltDeg, fovDeg: 120 },
    droneScale: 2,
  };
  // Optional start-up choices, e.g. ?arena=grass&view=chase (bookmarkable).
  const params = new URLSearchParams(location.search);
  const initialView = EXTERNAL_VIEWS.find((v) => v === params.get('view'));
  if (initialView) settings.rig.view = initialView;
  const viewButtons = byId('view-buttons');
  const chase = byId('chase-settings');
  const buttons = EXTERNAL_VIEWS.map((view) => h('button', {
    onclick: () => {
      settings.rig.view = view;
      sync();
    },
  }, VIEW_LABEL[view]));
  viewButtons.append(...buttons);
  const sync = () => {
    buttons.forEach((b, i) => b.classList.toggle('on', EXTERNAL_VIEWS[i] === settings.rig.view));
    chase.hidden = settings.rig.view !== 'chase';
  };
  sync();

  const zoom = (factor: number) => {
    settings.rig.zoom = clamp(settings.rig.zoom * factor, ...ZOOM_RANGE);
  };
  byId('zoom-in').addEventListener('click', () => zoom(1 / 1.25));
  byId('zoom-out').addEventListener('click', () => zoom(1.25));
  byId('ext-canvas').addEventListener('wheel', (e) => {
    e.preventDefault();
    zoom(Math.exp(e.deltaY * 0.001));
  }, { passive: false });

  const number = (id: string, apply: (v: number) => void) => {
    const el = byId<HTMLInputElement>(id);
    el.addEventListener('input', () => {
      if (el.value !== '' && Number.isFinite(Number(el.value))) apply(Number(el.value));
    });
    return el;
  };
  number('chase-distance', (v) => (settings.rig.chaseDistance = clamp(v, 0.5, 20)));
  number('chase-height', (v) => (settings.rig.chaseHeight = clamp(v, -2, 10)));

  const slider = (id: string, initial: number, apply: (v: number) => void) => {
    const el = byId<HTMLInputElement>(id);
    const out = byId<HTMLOutputElement>(`${id}-v`);
    el.value = String(initial);
    out.value = String(initial);
    el.addEventListener('input', () => {
      apply(Number(el.value));
      out.value = el.value;
    });
  };
  slider('uptilt', settings.goggle.uptiltDeg, (v) => (settings.goggle.uptiltDeg = v));
  slider('fov', settings.goggle.fovDeg, (v) => (settings.goggle.fovDeg = v));

  const scale = byId<HTMLSelectElement>('drone-scale');
  scale.addEventListener('change', () => {
    settings.droneScale = Number(scale.value);
    cb.onDroneScale(settings.droneScale);
  });
  const arena = byId<HTMLSelectElement>('arena-select');
  arena.addEventListener('change', () => cb.onArena(arena.value as ArenaId));
  const initialArena = params.get('arena');
  if (initialArena && initialArena in ARENAS) {
    arena.value = initialArena;
    cb.onArena(initialArena as ArenaId);
  }
  for (const id of ['reset-btn', 'reset-corner']) byId(id).addEventListener('click', () => cb.onReset());
  window.addEventListener('keydown', (e) => {
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement;
    if (!typing && (e.key === 'r' || e.key === 'R')) cb.onReset();
  });
  return settings;
}

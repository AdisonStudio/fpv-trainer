import { DEFAULT_DRONE } from '../config/drone';
import { DEFAULT_RATES, validRates, type LinearRates } from '../fc/rates';
import { ARENAS, type ArenaId } from '../physics/arena';
import { SceneView } from '../render/scene-view';
import { FlightSim } from '../sim/flight-sim';
import { InputTimeline, NEUTRAL } from '../sim/input-timeline';
import { createControllerPanel } from '../ui/controller-panel';
import { byId, setText } from '../ui/dom';
import { createFlightPanels } from '../ui/flight-panels';
import { createStickView } from '../ui/stick-view';
import { createWizardDialog } from '../ui/wizard-dialog';
import type { InputController } from './input-controller';
import { createViewControls } from './view-controls';

const MAX_FRAME_MS = 100; // a long stall (tab switch, debugger) must not fast-forward physics
const INPUT_POLL_MS = 4; // same as tools/usb-test.html; browsers clamp timers to ≥ 4 ms
const KEEP_INPUT_MS = 5000;

/** Wires input → simulation → panels. Every panel reads the same FlightSample each frame. */
export function startApp(input: InputController): void {
  let arena = ARENAS.gym;
  let rates: LinearRates = { ...DEFAULT_RATES };
  let timeline = new InputTimeline();
  const sim = new FlightSim({ drone: DEFAULT_DRONE, arena, rates });
  const scene = new SceneView(byId<HTMLCanvasElement>('ext-canvas'), byId<HTMLCanvasElement>('goggle-canvas'));

  const reset = () => {
    sim.reset({ drone: DEFAULT_DRONE, arena, rates });
    timeline = new InputTimeline();
  };
  const view = createViewControls({
    onArena: (id: ArenaId) => {
      arena = ARENAS[id];
      scene.setArena(id);
      reset();
    },
    onDroneScale: (s) => scene.setDroneScale(s),
    onReset: reset,
  });
  scene.setDroneScale(view.droneScale);
  const controller = createControllerPanel(input, (next) => {
    if (!validRates(next)) throw new Error('Rates 需介於 1–1800 °/s');
    rates = next;
    sim.setRates(rates);
  }, rates);
  const wizard = createWizardDialog(input);
  const sticks = createStickView();
  const panels = createFlightPanels();
  const pill = byId('conn-pill');
  const deviceName = byId('conn-device');

  const fps = byId('fps');
  let frames = 0;
  let fpsSince = performance.now();
  let last = performance.now();
  const poller = setInterval(() => {
    try {
      input.poll(performance.now());
    } catch (error) {
      clearInterval(poller);
      showFatal(error);
    }
  }, INPUT_POLL_MS);
  // Hidden tabs get no animation frames, so tell the arm gate right away (spec: hide/blur = disarm).
  const leave = () => input.tick(performance.now(), false);
  document.addEventListener('visibilitychange', () => document.hidden && leave());
  window.addEventListener('blur', leave);
  const frame = (now: number) => {
    try {
      const dt = Math.min(now - last, MAX_FRAME_MS);
      last = now;
      const pageActive = document.visibilityState === 'visible' && document.hasFocus();
      const snap = input.tick(now, pageActive);
      if (!snap.gate.paused && !snap.wizard) {
        timeline.push({ ...(snap.flight ?? NEUTRAL), t: sim.now });
        sim.advanceTo(sim.now + dt, timeline);
        timeline.trimBefore(sim.now - KEEP_INPUT_MS);
      }
      setText(pill, snap.connection);
      pill.className = `pill ${snap.connection}`;
      setText(deviceName, snap.selected ?? '');
      controller(snap, now);
      wizard(snap);
      sticks(snap.frame, snap.gate.armed, now);
      frames++;
      if (now - fpsSince >= 1000) {
        setText(fps, `${Math.round((frames * 1000) / (now - fpsSince))} fps`);
        frames = 0;
        fpsSince = now;
      }
      const sample = sim.latest;
      panels(sample, snap.gate.armed);
      scene.render(sample, view.rig, view.goggle, arena);
      requestAnimationFrame(frame);
    } catch (error) {
      clearInterval(poller);
      showFatal(error);
    }
  };
  requestAnimationFrame(frame);
}

function showFatal(error: unknown): never {
  const fatal = byId('fatal');
  fatal.hidden = false;
  fatal.textContent = `程式錯誤，已停止：${error instanceof Error ? error.message : String(error)}\n請重新整理頁面；若重複發生，請回報此訊息。`;
  throw error;
}

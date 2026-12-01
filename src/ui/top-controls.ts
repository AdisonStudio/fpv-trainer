import { FLIGHT_MODE_LABEL, FLIGHT_MODES, type FlightMode } from '../fc/level';
import { isTyping } from '../app/view-controls';
import { byId, h, setText } from './dom';

/** Frames-per-second readout in the title bar (spec: 60 fps target). Call once per frame. */
export function createFpsCounter(): (now: number) => void {
  const el = byId('fps');
  let frames = 0;
  let since = performance.now();
  return (now) => {
    frames++;
    if (now - since < 1000) return;
    setText(el, `${Math.round((frames * 1000) / (now - since))} fps`);
    frames = 0;
    since = now;
  };
}

/** Flight-mode picker (Acro / Angle / Horizon) in the title bar; M cycles. ?flight=angle to start in a mode. */
export function createFlightModeControl(): () => FlightMode {
  const select = byId<HTMLSelectElement>('flight-mode');
  select.append(...FLIGHT_MODES.map((m) => h('option', { value: m }, FLIGHT_MODE_LABEL[m])));
  let mode: FlightMode = FLIGHT_MODES.find((m) => m === new URLSearchParams(location.search).get('flight')) ?? 'acro';
  select.value = mode;
  select.addEventListener('change', () => (mode = select.value as FlightMode));
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM' || isTyping(e) || e.repeat) return;
    mode = FLIGHT_MODES[(FLIGHT_MODES.indexOf(mode) + 1) % FLIGHT_MODES.length]!;
    select.value = mode;
  });
  return () => mode;
}

/** Bottom panel tabs (遙控器／控制設定／紀錄): each button shows the element named in data-tab. */
export function wireTabs(): void {
  const buttons = [...byId('tabs').querySelectorAll('button')];
  for (const tab of buttons) {
    tab.addEventListener('click', () => {
      for (const other of buttons) {
        other.classList.toggle('on', other === tab);
        byId(other.dataset.tab!).hidden = other !== tab;
      }
    });
  }
}

/** Connection pill (state name doubles as its CSS class) and the selected device name. */
export function createConnectionView(): (connection: string, device: string | null) => void {
  const pill = byId('conn-pill');
  const name = byId('conn-device');
  return (connection, device) => {
    setText(pill, connection);
    pill.className = `pill ${connection}`;
    setText(name, device ?? '');
  };
}

import { collisionRadiusM, DEFAULT_DRONE, GRAVITY } from '../config/drone';
import { ceilingAt, type Arena } from '../physics/arena';
import { pilotRates } from '../fc/rates';
import { rotate, tiltDeg } from '../math/quat';
import { DEG, length, scale, vec3 } from '../math/vec3';
import type { GoggleSettings } from '../render/scene-view';
import type { FlightSample } from '../sim/sample';
import { createGoggleOsd } from './goggle-osd';
import { byId, h, setText } from './dom';

const fmt = (v: number, digits = 0) => (Object.is(Math.round(v), -0) ? 0 : v).toFixed(digits);

/** Derived numbers every panel shows; computed once per frame from one FlightSample. */
export function readings(s: FlightSample) {
  const { state, thrust } = s;
  const thrustWorld = rotate(state.q, vec3(0, thrust, 0));
  return {
    altitude: state.pos.y,
    speed: length(state.vel),
    climb: state.vel.y,
    tilt: tiltDeg(state.q),
    targetRates: pilotRates(scale(s.rateTarget, DEG)),
    actualRates: pilotRates(state.omega),
    thrust,
    thrustVertical: thrustWorld.y,
    weight: DEFAULT_DRONE.massKg * GRAVITY,
  };
}

export type Readings = ReturnType<typeof readings>;

export function createFlightPanels() {
  const readout = byId('ext-readout');
  const overlay = byId('crash-overlay');
  const reason = byId('crash-reason');
  const osd = {
    throttle: byId('osd-throttle'), alt: byId('osd-alt'), arm: byId('osd-arm'), rot: byId('osd-rot'), time: byId('osd-time'),
  };
  const rows = ['搖桿 %', '目標角速度 °/s', '實際角速度 °/s'] as const;
  const cells = rows.map(() => [h('td'), h('td'), h('td')] as const);
  const tilt = h('td', { colspan: 3 });
  const vertical = h('td', { colspan: 3 });
  byId('causal').append(
    h('tr', {}, h('th'), h('th', {}, 'pitch'), h('th', {}, 'roll'), h('th', {}, 'yaw')),
    ...rows.map((label, i) => h('tr', {}, h('th', {}, label), ...cells[i]!)),
    h('tr', {}, h('th', {}, '傾角'), tilt),
    h('tr', {}, h('th', {}, '推力垂直分量'), vertical),
  );
  const items = ['高度', '速度', '爬升', '傾角', '推力', '對地', '對頂'].map((k) => {
    const dd = h('dd');
    readout.append(h('dt', {}, k), dd);
    return dd;
  });

  /** `rotation0`: pitch integral at the attempt start, so the OSD shows how far into the flip we are. */
  const scale = createGoggleOsd();
  return (s: FlightSample, armed: boolean, rotation0: number, arena: Arena, goggle: GoggleSettings): void => {
    scale(s, goggle);
    const r = readings(s);
    const sticks = [s.input.pitch * 100, s.input.roll * 100, s.input.yaw * 100];
    const target = [r.targetRates.pitch, r.targetRates.roll, r.targetRates.yaw];
    const actual = [r.actualRates.pitch, r.actualRates.roll, r.actualRates.yaw];
    [sticks, target, actual].forEach((values, row) => values.forEach((v, col) => setText(cells[row]![col]!, fmt(v))));
    setText(tilt, `${fmt(r.tilt)}°`);
    setText(vertical, `${fmt(r.thrustVertical, 1)} N（重量 ${fmt(r.weight, 1)} N）${r.thrustVertical < 0 ? ' ↓ 推力把機體往下推' : ''}`);
    vertical.classList.toggle('down', r.thrustVertical < 0);

    const [alt, speed, climb, tiltEl, thrust, ground, roof] = items as HTMLElement[] as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
    const radius = collisionRadiusM(DEFAULT_DRONE);
    setText(ground, `${fmt(r.altitude - radius, 1)} m`);
    const top = ceilingAt(arena, s.state.pos.x, s.state.pos.z);
    setText(roof, top === null ? '—' : `${fmt(top - r.altitude - radius, 1)} m`);
    setText(alt, `${fmt(r.altitude, 2)} m`);
    setText(speed, `${fmt(r.speed, 1)} m/s`);
    setText(climb, `${fmt(r.climb, 1)} m/s`);
    setText(tiltEl, `${fmt(r.tilt)}°`);
    setText(thrust, `${fmt(r.thrust, 1)} N`);

    setText(osd.throttle, `THR ${fmt(s.input.throttle * 100)}%`);
    setText(osd.alt, `ALT ${fmt(r.altitude, 1)} m`);
    setText(osd.arm, `${armed ? 'ARMED' : 'DISARMED'} · ${s.input.mode.toUpperCase()}`);
    setText(osd.rot, `ROT ${fmt(Math.abs(s.rotation.pitch - rotation0))}°  TILT ${fmt(r.tilt)}°`);
    setText(osd.time, `${(s.t / 1000).toFixed(1)} s`);

    overlay.hidden = !s.state.crashed;
    setText(reason, s.state.crashed ? `墜毀：${s.state.crashReason ?? ''}` : '');
  };
}

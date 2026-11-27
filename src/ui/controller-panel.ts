import type { InputController, InputSnapshot } from '../app/input-controller';
import type { LinearRates } from '../fc/rates';
import { MAX_DEADZONE, type ArmBinding } from '../input/profile';
import { SLOW_INTERVAL_MS } from '../input/rate-meter';
import { STICK_CHANNELS } from '../input/types';
import { byId, guarded, h, setText } from './dom';

const CHECKLIST = [
  '遙控器選 USB Joystick (HID)，接上方 USB-C',
  '確認是資料線（不是只能充電的線）',
  '先動一下搖桿，瀏覽器才會露出裝置',
  '用一般分頁開啟（不要在嵌入視窗或 iframe）',
];

export const armText = (a: ArmBinding | null | undefined): string =>
  !a ? '未綁定' : a.kind === 'button' ? `button ${a.index}` : `axis ${a.index}（${a.onAbove ? '>' : '<'} ${a.threshold.toFixed(2)}）`;

function bar(value: number): HTMLElement {
  const i = h('i');
  const left = Math.min(50, 50 + value * 50);
  i.style.left = `${left}%`;
  i.style.width = `${Math.abs(value) * 50}%`;
  return h('div', { class: 'bar' }, i);
}

export function createControllerPanel(input: InputController, onRates: (r: LinearRates) => void, initialRates: LinearRates) {
  const root = byId('controller');
  let flash: { text: string; until: number } | null = null;
  const report = (text: string) => (flash = { text, until: performance.now() + 8000 });
  const run = (fn: () => void) => guarded(report, fn)();

  const device = h('select', { onchange: () => run(() => input.selectDevice(device.value || null)) });
  const conn = h('span');
  const rate = h('span');
  const armInfo = h('span', { class: 'muted' });
  const calibrate = h('button', { onclick: () => run(() => input.startCalibration()) }, '校正');
  const clear = h('button', { onclick: () => run(() => input.clearCalibration()) }, '清除校正');
  const axes = h('div', { class: 'axes' });
  const buttons = h('div', { class: 'buttons' });
  const mapping = h('div', { class: 'mapping' });
  const deadzone = h('input', { type: 'number', min: 0, max: MAX_DEADZONE, step: 0.01, value: 0 });
  deadzone.addEventListener('change', () => run(() => input.setDeadzone(Number(deadzone.value))));
  const msg = h('div', { class: 'msg' });

  const rateInputs = Object.fromEntries(
    (['roll', 'pitch', 'yaw'] as const).map((k) => [k, h('input', { type: 'number', min: 50, max: 1800, step: 10, value: initialRates[k] })]),
  ) as Record<keyof LinearRates, HTMLInputElement>;
  for (const el of Object.values(rateInputs)) {
    el.addEventListener('change', () => run(() => onRates({
      roll: Number(rateInputs.roll.value), pitch: Number(rateInputs.pitch.value), yaw: Number(rateInputs.yaw.value),
    })));
  }

  const selects = Object.fromEntries(STICK_CHANNELS.map((n) => [n, h('select')])) as Record<string, HTMLSelectElement>;
  const inverts = Object.fromEntries(STICK_CHANNELS.map((n) => [n, h('input', { type: 'checkbox' })])) as Record<string, HTMLInputElement>;
  for (const n of STICK_CHANNELS) {
    selects[n]!.addEventListener('change', () => run(() => input.editChannel(n, { index: Number(selects[n]!.value) })));
    inverts[n]!.addEventListener('change', () => run(() => input.editChannel(n, { inverted: inverts[n]!.checked })));
    mapping.append(h('span', {}, n), selects[n]!, h('label', {}, inverts[n]!, '反向'));
  }

  root.append(
    h('div', {}, h('h2', {}, '遙控器'), device, h('div', {}, '狀態 ', conn), h('div', {}, '更新頻率 ', rate), h('div', {}, 'Arm ', armInfo), h('div', {}, calibrate, ' ', clear)),
    h('div', { class: 'raw' }, h('h2', {}, 'Raw 讀數'), axes, buttons),
    h('div', {}, h('h2', {}, '通道指派'), mapping, h('label', {}, 'Deadzone ', deadzone)),
    h('div', {}, h('h2', {}, 'Rates（線性，°/s）'), ...(['roll', 'pitch', 'yaw'] as const).map((k) => h('label', {}, `${k} `, rateInputs[k]))),
    msg,
  );

  let deviceKey = '';
  let axisCount = -1;

  return (snap: InputSnapshot, now: number): void => {
    const key = snap.devices.map((d) => d.id).join('|');
    if (key !== deviceKey) {
      deviceKey = key;
      device.replaceChildren(h('option', { value: '' }, snap.devices.length ? '— 選擇裝置 —' : '未偵測到裝置'), ...snap.devices.map((d) => h('option', { value: d.id }, `${d.name}（${d.axes} 軸 / ${d.buttons} 鍵）`)));
    }
    if (document.activeElement !== device) device.value = snap.selected ?? '';
    setText(conn, snap.connection);
    setText(rate, !snap.rate ? (snap.raw ? '持續動搖桿以量測' : '—') : `${snap.rate.hz.toFixed(0)} Hz（平均 ${snap.rate.meanIntervalMs.toFixed(1)} ms）${snap.rate.slow ? ` ⚠ 超過 ${SLOW_INTERVAL_MS} ms` : ''}`);
    rate.classList.toggle('err', !!snap.rate?.slow);
    setText(armInfo, armText(snap.profile?.arm));
    calibrate.disabled = !snap.raw || !!snap.wizard;
    clear.disabled = !snap.profile || !snap.selected;

    const raw = snap.raw;
    if ((raw?.axes.length ?? 0) !== axisCount) {
      axisCount = raw?.axes.length ?? 0;
      for (const n of STICK_CHANNELS) selects[n]!.replaceChildren(...Array.from({ length: axisCount }, (_, i) => h('option', { value: i }, `axis ${i}`)));
    }
    axes.replaceChildren(...(raw?.axes ?? []).map((v, i) => h('div', { class: 'axis' }, `axis ${i}`, bar(v), v.toFixed(3))));
    buttons.replaceChildren(...(raw?.buttons ?? []).map((p, i) => h('span', { class: p ? 'on' : '' }, String(i))));

    for (const n of STICK_CHANNELS) {
      const cal = snap.profile?.channels[n];
      selects[n]!.disabled = inverts[n]!.disabled = !cal;
      if (cal && document.activeElement !== selects[n]) selects[n]!.value = String(cal.index);
      if (cal) inverts[n]!.checked = cal.inverted;
    }
    deadzone.disabled = !snap.profile;
    if (snap.profile && document.activeElement !== deadzone) deadzone.value = String(snap.profile.deadzone);

    if (flash && now > flash.until) flash = null;
    const text = flash?.text ?? snap.error ?? snap.gate.message;
    if (text) {
      msg.replaceChildren(h('h2', {}, '訊息'), h('div', { class: flash || snap.error ? 'err' : '' }, text));
    } else if (snap.connection === 'Disconnected') {
      msg.replaceChildren(h('h2', {}, snap.everConnected ? '裝置消失' : '讀不到裝置？'), h('ul', { class: 'checklist' }, ...CHECKLIST.map((c) => h('li', {}, c))));
    } else if (snap.connection === 'Connected') {
      msg.replaceChildren(h('h2', {}, '下一步'), h('div', {}, '尚未校正，不可飛行。按「校正」開始。'));
    } else msg.replaceChildren(h('h2', {}, '訊息'), h('div', { class: 'muted' }, snap.gate.armed ? '已 arm。' : '就緒：油門最低時切 arm。'));
  };
}

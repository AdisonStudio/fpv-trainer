import { t } from '../i18n/i18n';
import { DEFAULT_SETTINGS, exportSettings, importSettings, PROFILE_SLOTS, validateSettings, type UserSettings } from '../config/settings';
import { axisRate, RATE_AXES, type AxisRates, type RateProfile } from '../fc/rates';
import { throttleCurve, type ThrottleSettings } from '../fc/throttle';
import { byId, guarded, h, setText } from './dom';

const AXIS_COLOR = { roll: '#4fc3f7', pitch: '#ef5350', yaw: '#ffd54f' } as const;

function plot(canvas: HTMLCanvasElement, curves: { color: string; f: (x: number) => number }[], yMax: number, from = 0): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  const { width: w, height: hgt } = canvas;
  ctx.clearRect(0, 0, w, hgt);
  ctx.strokeStyle = '#2b313a';
  ctx.strokeRect(0.5, 0.5, w - 1, hgt - 1);
  for (const c of curves) {
    ctx.strokeStyle = c.color;
    ctx.beginPath();
    for (let i = 0; i <= 50; i++) {
      const x = from + (i / 50) * (1 - from);
      const px = ((x - from) / (1 - from)) * (w - 2) + 1;
      const py = hgt - 1 - (c.f(x) / yMax) * (hgt - 2);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
}

/** Rates (3 profiles, Actual/linear, per-axis expo), throttle curve, JSON export/import. */
export function createSettingsPanel(initial: UserSettings, onChange: (s: UserSettings) => void): (s: UserSettings) => void {
  const root = byId('settings-panel');
  let settings = initial;
  const msg = h('div', { class: 'msg' });
  const report = (text: string) => {
    msg.className = 'msg err';
    setText(msg, text);
  };
  const apply = (next: UserSettings) => guarded(report, () => {
    const checked = validateSettings(next);
    if (typeof checked === 'string') throw new Error(checked);
    msg.className = 'msg muted';
    setText(msg, t('set.applied'));
    onChange(checked);
  })();
  const profile = (): RateProfile => settings.rateProfiles[settings.activeProfile]!;
  const setProfile = (p: RateProfile) => apply({ ...settings, rateProfiles: settings.rateProfiles.map((x, i) => (i === settings.activeProfile ? p : x)) });

  const slot = h('select', { onchange: () => apply({ ...settings, activeProfile: Number(slot.value) }) });
  const name = h('input', { type: 'text', maxlength: 40, size: 14 });
  name.addEventListener('change', () => setProfile({ ...profile(), name: name.value }));
  const type = h('select', { onchange: () => setProfile({ ...profile(), type: type.value as RateProfile['type'] }) },
    h('option', { value: 'actual' }, 'Actual'), h('option', { value: 'linear' }, t('set.linear')));
  const cells = Object.fromEntries(RATE_AXES.map((axis) => [axis, Object.fromEntries((['center', 'max', 'expo'] as const).map((k) => {
    const el = h('input', { type: 'number', step: k === 'expo' ? 0.01 : 10, min: 0 });
    el.addEventListener('change', () => setProfile({ ...profile(), [axis]: { ...profile()[axis], [k]: Number(el.value) } }));
    return [k, el];
  })) as Record<keyof AxisRates, HTMLInputElement>])) as Record<(typeof RATE_AXES)[number], Record<keyof AxisRates, HTMLInputElement>>;
  const rateCanvas = h('canvas', { width: 150, height: 96, title: t('set.rateTitle') });
  const thr = Object.fromEntries((['mid', 'expo', 'min', 'max'] as const).map((k) => {
    const el = h('input', { type: 'number', step: 0.01, min: 0, max: 1 });
    el.addEventListener('change', () => apply({ ...settings, throttle: { ...settings.throttle, [k]: Number(el.value) } }));
    return [k, el];
  })) as Record<keyof ThrottleSettings, HTMLInputElement>;
  const thrCanvas = h('canvas', { width: 96, height: 96, title: t('set.thrTitle') });

  const file = h('input', { type: 'file', accept: 'application/json,.json' });
  file.hidden = true;
  file.addEventListener('change', () => {
    const chosen = file.files?.[0];
    if (!chosen) return;
    chosen.text().then((text) => apply(importSettings(text)), (e: unknown) => report(t('set.readFail', { reason: String(e) })))
      .catch((e: unknown) => report(e instanceof Error ? e.message : String(e)));
    file.value = '';
  });
  const exportBtn = h('button', { onclick: () => {
    const url = URL.createObjectURL(new Blob([exportSettings(settings)], { type: 'application/json' }));
    const a = h('a', { href: url, download: 'fpv-trainer-settings.json' });
    a.click();
    URL.revokeObjectURL(url);
  } }, t('set.export'));
  const importBtn = h('button', { onclick: () => file.click() }, t('set.import'));
  const resetBtn = h('button', { onclick: () => apply(DEFAULT_SETTINGS) }, t('set.reset'));

  root.append(
    h('div', {}, h('h2', {}, 'Rate profile'), slot, name, h('label', {}, `${t('set.type')} `, type)),
    h('div', {}, h('table', {},
      h('tr', {}, h('th'), h('th', {}, 'center °/s'), h('th', {}, 'max °/s'), h('th', {}, 'expo')),
      ...RATE_AXES.map((axis) => h('tr', {}, h('th', { style: `color:${AXIS_COLOR[axis]}` }, axis), h('td', {}, cells[axis].center), h('td', {}, cells[axis].max), h('td', {}, cells[axis].expo))))),
    h('div', {}, h('h2', {}, t('set.rateCurve')), rateCanvas),
    h('div', {}, h('h2', {}, 'Throttle'), ...(['mid', 'expo', 'min', 'max'] as const).map((k) => h('label', {}, `${k} `, thr[k]))),
    h('div', {}, h('h2', {}, t('set.thrCurve')), thrCanvas),
    h('div', {}, h('h2', {}, t('set.save')), exportBtn, importBtn, resetBtn, file, msg),
  );

  const render = (s: UserSettings) => {
    settings = s;
    const p = profile();
    slot.replaceChildren(...Array.from({ length: PROFILE_SLOTS }, (_, i) => h('option', { value: i }, `${i + 1}. ${s.rateProfiles[i]!.name}`)));
    slot.value = String(s.activeProfile);
    name.value = p.name;
    type.value = p.type;
    for (const axis of RATE_AXES) {
      for (const k of ['center', 'max', 'expo'] as const) cells[axis][k].value = String(p[axis][k]);
      cells[axis].center.disabled = cells[axis].expo.disabled = p.type === 'linear';
    }
    for (const k of ['mid', 'expo', 'min', 'max'] as const) thr[k].value = String(s.throttle[k]);
    plot(rateCanvas, RATE_AXES.map((axis) => ({ color: AXIS_COLOR[axis], f: (x: number) => axisRate(x, p[axis], p.type) })), 2000);
    plot(thrCanvas, [{ color: '#66bb6a', f: (x: number) => throttleCurve(x, s.throttle) }], 1);
  };
  render(initial);
  return render;
}

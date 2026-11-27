import type { LossReport } from '../analysis/altitude-loss';
import { PLAYBACK_SPEEDS } from '../record/player';
import type { FlightSample } from '../sim/sample';
import { byId, h, setText } from './dom';
import { CURVES, drawTimeline, timeAxis } from './timeline-draw';

export interface TimelineState {
  samples: readonly FlightSample[];
  cursorT: number;
  loss: LossReport | null;
  replaying: boolean;
  playing: boolean;
  speed: number;
  label: string;
  canReplay: boolean;
}

export interface TimelineActions {
  seek(t: number): void; // also enters replay when live
  playPause(): void;
  restart(): void;
  speed(s: number): void;
  live(): void;
  replayLast(): void;
}

/** Time-axis panel: curves, cursor drag (scrub), and playback controls (spec 時間軸／Replay). */
export function createTimeline(act: TimelineActions): (s: TimelineState) => void {
  const root = byId('timeline-panel');
  const canvas = h('canvas');
  const play = h('button', { onclick: () => act.playPause(), title: '播放／暫停' }, '▶');
  const restart = h('button', { onclick: () => act.restart(), title: '重頭' }, '⏮');
  const speed = h('select', { onchange: () => act.speed(Number(speed.value)), title: '播放速度' },
    ...PLAYBACK_SPEEDS.map((v) => h('option', { value: v }, `${v}×`)));
  const live = h('button', { onclick: () => act.live() }, '回到即時');
  const last = h('button', { onclick: () => act.replayLast() }, '回放上一次');
  const label = h('span', { class: 'muted' });
  const key = h('span', { class: 'key' }, ...CURVES.map((c) => {
    const i = h('i');
    i.style.background = c.color;
    return h('span', {}, i, c.label);
  }), h('span', { class: 'muted' }, '底色：紅＝推力向下、橘＝低推力下墜、紫＝煞車太晚'));
  root.append(h('div', { class: 'ctl' }, h('strong', {}, '時間軸'), play, restart, speed, live, last, label, key), canvas);

  let dragging = false;
  let current: readonly FlightSample[] = [];
  const seekAt = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    act.seek(timeAxis(current, canvas.width).t(x));
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (current.length < 2) return;
    dragging = true;
    canvas.setPointerCapture(e.pointerId);
    seekAt(e);
  });
  canvas.addEventListener('pointermove', (e) => dragging && seekAt(e));
  canvas.addEventListener('pointerup', () => (dragging = false));
  canvas.addEventListener('pointercancel', () => (dragging = false));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  return (s) => {
    current = s.samples;
    const w = Math.round(canvas.clientWidth);
    const hgt = Math.round(canvas.clientHeight);
    if (w > 0 && hgt > 0 && (canvas.width !== w || canvas.height !== hgt)) {
      canvas.width = w;
      canvas.height = hgt;
    }
    drawTimeline(ctx, s.samples, s.cursorT, s.loss);
    setText(play, s.playing ? '⏸' : '▶');
    play.disabled = restart.disabled = !s.replaying;
    live.disabled = !s.replaying;
    last.disabled = !s.canReplay;
    if (document.activeElement !== speed) speed.value = String(s.speed);
    const t0 = s.samples[0]?.t ?? 0;
    setText(label, `${s.label}　${((s.cursorT - t0) / 1000).toFixed(2)} s`);
  };
}

import type { TrackerView } from '../maneuvers/tracker';
import { PHASE_IDS, type ManeuverDef, type PhaseId } from '../maneuvers/types';
import { byId, h, setText } from './dom';

export interface PhaseOptions {
  segment: PhaseId;
  speed: number;
  startAltitude: number;
  punchThrottle: number;
  passStreak: number;
}

export interface PhasePanelState {
  maneuver: ManeuverDef | null;
  mode: 'demo' | 'segment' | 'practice';
  tracker: TrackerView | null; // live or replay-derived
  held: boolean;
  armed: boolean;
  releaseAt: number; // throttle that releases the craft
  replaying: boolean;
  flightMode: 'acro' | 'angle' | 'horizon';
  options: PhaseOptions;
}

const STATUS_HINT: Record<string, string> = {
  Ready: '油門最低時 arm',
  Armed: '',
  Flying: '準備好後起翻',
  'Maneuver Active': '',
  Recovering: '回正並穩住高度',
  Completed: '完成！看指標，按 R 重試',
  Failed: '按 R 重試',
};

/** Phase indicator: status, four phase cards with stick hints, and mode options (spec 階段指示). */
export function createPhasePanel(onOptions: (o: Partial<PhaseOptions>) => void): (s: PhasePanelState) => void {
  const root = byId('phase-panel');
  const statusName = h('b');
  const statusHint = h('span', { class: 'muted' });
  const cards = h('div', { class: 'cards' });
  const segment = h('select', { onchange: () => onOptions({ segment: segment.value as PhaseId }) });
  const speed = h('select', { onchange: () => onOptions({ speed: Number(speed.value) }) },
    ...[0.25, 0.5, 0.75, 1].map((v) => h('option', { value: v }, `${v}×`)));
  const alt = h('input', { type: 'number', min: 3, max: 14, step: 0.5 });
  alt.addEventListener('change', () => onOptions({ startAltitude: Number(alt.value) }));
  const punch = h('input', { type: 'number', min: 0.4, max: 1, step: 0.05 });
  punch.addEventListener('change', () => onOptions({ punchThrottle: Number(punch.value) }));
  const streak = h('input', { type: 'number', min: 1, max: 10, step: 1 });
  streak.addEventListener('change', () => onOptions({ passStreak: Math.max(1, Math.min(10, Math.round(Number(streak.value)))) }));
  const rows = {
    segment: [h('span', {}, '從'), segment],
    speed: [h('span', {}, '速度'), speed],
    alt: [h('span', {}, '起始高度 m'), alt],
    punch: [h('span', {}, '起跳推力'), punch],
    streak: [h('span', {}, '連續達標'), streak],
  };
  const opts = h('div', { class: 'opts' }, ...Object.values(rows).flat());
  root.append(h('div', { class: 'status' }, h('h2', {}, '階段指示'), statusName, statusHint), cards, opts);
  let built: ManeuverDef | null | undefined;

  return (s) => {
    if (built !== s.maneuver) {
      built = s.maneuver;
      cards.replaceChildren(...(s.maneuver?.phases ?? []).map((p) => h('div', { class: 'card', 'data-phase': p.id },
        h('b', {}, p.name), h('div', {}, p.goal), h('div', {}, `左桿：${p.left}`), h('div', {}, `右桿：${p.right}`))));
      if (!s.maneuver) cards.replaceChildren(h('div', { class: 'card cur' }, h('b', {}, '自由飛行'), h('div', {}, '起飛、前進、轉向、降落。選擇招式開始訓練。'), h('div', {}, '每次起飛到落地會存成一筆紀錄，可在時間軸回放。')));
      segment.replaceChildren(...(s.maneuver?.phases ?? []).map((p) => h('option', { value: p.id }, p.id === 'prep' ? '整套' : p.name)));
    }
    const t = s.tracker;
    const curIdx = t ? PHASE_IDS.indexOf(t.phase) : -1;
    for (const card of cards.children) {
      const idx = PHASE_IDS.indexOf((card as HTMLElement).dataset.phase as PhaseId);
      if (idx < 0) continue;
      card.classList.toggle('cur', idx === curIdx && !t?.finished);
      card.classList.toggle('done', idx < curIdx || (!!t?.finished && t.status === 'Completed'));
    }
    const status = !s.maneuver ? '自由飛行' : t?.status ?? 'Ready';
    setText(statusName, s.replaying ? `回放：${status}` : status);
    let hint = s.maneuver ? STATUS_HINT[status] ?? '' : '';
    if (s.maneuver && s.held && s.armed) hint = `油門推到 ${(s.releaseAt * 100).toFixed(0)}% ±5% 放開機體`;
    if (s.maneuver && s.mode === 'demo') hint = '示範自動播放；按 R 重播';
    if (t?.failReason) hint = `${t.failReason}；按 R 重試`;
    if (s.maneuver && s.mode !== 'demo' && !s.replaying && s.flightMode === 'angle') hint = 'Angle 模式不能翻轉：按 M 切到 Acro 或 Horizon';
    setText(statusHint, hint);
    const show = (row: HTMLElement[], on: boolean) => row.forEach((el) => (el.hidden = !on));
    show(rows.segment, !!s.maneuver && s.mode === 'segment');
    show(rows.speed, !!s.maneuver && s.mode !== 'practice');
    show(rows.alt, !!s.maneuver);
    show(rows.punch, !!s.maneuver && s.mode === 'demo');
    show(rows.streak, !!s.maneuver && s.mode === 'practice');
    if (document.activeElement !== streak) streak.value = String(s.options.passStreak);
    if (document.activeElement !== segment) segment.value = s.options.segment;
    if (document.activeElement !== speed) speed.value = String(s.options.speed);
    if (document.activeElement !== alt) alt.value = String(s.options.startAltitude);
    if (document.activeElement !== punch) punch.value = String(s.options.punchThrottle);
  };
}

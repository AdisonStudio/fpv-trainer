import { LOSS_LABEL } from '../analysis/altitude-loss';
import type { Attempt } from '../app/attempts';
import { byId, h } from './dom';

const f1 = (v: number | null, unit: string) => (v === null ? '—' : `${v.toFixed(1)} ${unit}`);
const f0 = (v: number | null, unit: string) => (v === null ? '—' : `${v.toFixed(0)} ${unit}`);
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`;

/** Metrics row for the attempt on screen (spec 指標列). Rebuilt only when the attempt changes. */
export function createMetricsBar(): (attempt: Attempt | null, streak: number, live: string | null) => void {
  const root = byId('metrics');
  let shown: Attempt | null | undefined;
  let shownStreak = -1;
  let shownLive: string | null = null;
  return (a, streak, live) => {
    if (a === shown && streak === shownStreak && live === shownLive) return;
    shown = a;
    shownStreak = streak;
    shownLive = live;
    if (!a) {
      root.replaceChildren(h('h2', {}, '指標'), h('span', { class: 'muted' }, live ?? '完成一次嘗試後顯示指標與評估'));
      return;
    }
    const m = a.metrics;
    const e = a.evaluation;
    const items: (Node | string)[] = [h('h2', {}, a.label.split(' ')[0] ?? '指標')];
    if (e) {
      items.push(h('span', { class: `verdict ${e.passed ? 'ok' : e.status === '完成' ? '' : 'bad'}` }, e.status));
      for (const flag of e.flags) items.push(h('span', { class: 'flag' }, `⚑ ${flag}`));
    }
    items.push(
      h('span', {}, `旋轉 ${f0(m.totalRotationDeg, '°')}`),
      h('span', {}, `旋轉時間 ${f0(m.rotationTimeMs, 'ms')}`),
      h('span', {}, `放桿 ${f0(m.releaseAngleDeg, '°')}`),
      h('span', {}, `偏軸 roll ${m.offAxisDeg.roll.toFixed(0)}° / yaw ${m.offAxisDeg.yaw.toFixed(0)}°`),
      h('span', {}, `最大掉高 ${f1(m.maxLoss, 'm')}`),
      h('span', {}, `終點高度差 ${f1(m.endDiff, 'm')}`),
      h('span', {}, `地面淨空 ${f1(m.groundClearance, 'm')}`),
    );
    if (m.ceilingClearance !== null) items.push(h('span', {}, `天花板淨空 ${f1(m.ceilingClearance, 'm')}`));
    items.push(h('span', {}, `改出 ${f0(m.recoveryTimeMs, 'ms')}`));
    if (a.loss.main) {
      const sp = a.loss.split;
      items.push(h('span', { class: 'cause', title: lossTitle(a) }, `掉高主因：${LOSS_LABEL[a.loss.main]}（重力 ${signed(sp.gravity)} m、推力 ${signed(sp.thrust)} m）`));
    }
    if (a.maneuver && a.mode === 'practice') items.push(h('span', {}, `連續達標 ${streak}/${a.maneuver.passStreak}${streak >= a.maneuver.passStreak ? ' ✓ 通過' : ''}`));
    root.replaceChildren(...items);
  };
}

function lossTitle(a: Attempt): string {
  const l = a.loss;
  const s = l.split;
  return `高度變化 ${s.actual.toFixed(2)} m ≈ 初速 ${s.initialVelocity.toFixed(2)} + 重力 ${s.gravity.toFixed(2)} + 推力 ${s.thrust.toFixed(2)} + 阻力 ${s.drag.toFixed(2)}\n`
    + (Object.entries(l.totals) as [keyof typeof LOSS_LABEL, number][]).map(([k, v]) => `${LOSS_LABEL[k]}：${v.toFixed(2)} m`).join('\n');
}

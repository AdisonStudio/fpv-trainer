import { t } from '../i18n/i18n';
import { lossLabel, type LossKind } from '../analysis/altitude-loss';
import { flagText, statusText } from '../maneuvers/evaluate';
import type { Attempt } from '../training/attempt-types';
import { byId, h } from './dom';
import { checkText } from '../drills/text';
import type { SkillProgress } from '../app/progress';

/** "Recent ✓ ✓ ✗ ✓ — passed" for the attempt's skill, side and flight mode. */
const progressText = (p: SkillProgress): string =>
  `${t('met.recent', { list: p.recent.map((ok) => (ok ? '✓' : '✗')).join(' ') })}${p.passed ? t('met.passed') : ''}`;

const f1 = (v: number | null, unit: string) => (v === null ? '—' : `${v.toFixed(1)} ${unit}`);
const f0 = (v: number | null, unit: string) => (v === null ? '—' : `${v.toFixed(0)} ${unit}`);
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`;

/** Metrics row for the attempt on screen (spec 指標列). Rebuilt only when the attempt changes. */
export function createMetricsBar(): (attempt: Attempt | null, progress: SkillProgress | null, live: string | null) => void {
  const root = byId('metrics');
  let shown: Attempt | null | undefined;
  let shownProgress: string | null = null;
  let shownLive: string | null = null;
  return (a, progress, live) => {
    const p = progress && progressText(progress);
    if (a === shown && p === shownProgress && live === shownLive) return;
    shown = a;
    shownProgress = p;
    shownLive = live;
    if (!a) {
      root.replaceChildren(h('h2', {}, t('met.title')), h('span', { class: 'muted' }, live ?? t('met.empty')));
      return;
    }
    if (a.drillResult) { // a drill: each check with its target
      const r = a.drillResult;
      root.replaceChildren(h('h2', {}, a.label.split(' ')[0] ?? t('met.title')), h('span', { class: `verdict ${r.success ? 'ok' : 'bad'}` }, t(r.success ? 'drill.passed' : 'drill.failed')),
        ...r.checks.map((c) => h('span', { class: c.ok ? '' : 'flag' }, checkText(c))), ...(p ? [h('span', {}, p)] : []));
      return;
    }
    const m = a.metrics;
    const e = a.evaluation;
    const items: (Node | string)[] = [h('h2', {}, a.label.split(' ')[0] ?? t('met.title'))];
    if (e) {
      items.push(h('span', { class: `verdict ${e.passed ? 'ok' : e.status === 'complete' ? '' : 'bad'}` }, statusText(e.status)));
      for (const flag of e.flags) items.push(h('span', { class: 'flag' }, `⚑ ${flagText(flag)}`));
    }
    items.push(
      h('span', {}, t('met.rotation', { v: f0(m.totalRotationDeg, '°') })),
      h('span', {}, t('met.rotTime', { v: f0(m.rotationTimeMs, 'ms') })),
      h('span', {}, t('met.release', { v: f0(m.releaseAngleDeg, '°') })),
      h('span', {}, t('met.offAxis', { r: m.offAxisDeg.roll.toFixed(0), y: m.offAxisDeg.yaw.toFixed(0) })),
      h('span', {}, t('met.maxLoss', { v: f1(m.maxLoss, 'm') })),
      h('span', {}, t('met.endDiff', { v: f1(m.endDiff, 'm') })),
      h('span', {}, t('met.ground', { v: f1(m.groundClearance, 'm') })),
    );
    if (m.ceilingClearance !== null) items.push(h('span', {}, t('met.ceiling', { v: f1(m.ceilingClearance, 'm') })));
    items.push(h('span', {}, t('met.recovery', { v: f0(m.recoveryTimeMs, 'ms') })));
    if (a.loss.main) {
      const sp = a.loss.split;
      items.push(h('span', { class: 'cause', title: lossTitle(a) }, t('met.cause', { cause: lossLabel(a.loss.main), g: signed(sp.gravity), t: signed(sp.thrust) })));
    }
    if (p) items.push(h('span', {}, p));
    root.replaceChildren(...items);
  };
}

function lossTitle(a: Attempt): string {
  const l = a.loss;
  const s = l.split;
  const head = t('met.split', { actual: s.actual.toFixed(2), v0: s.initialVelocity.toFixed(2), g: s.gravity.toFixed(2), t: s.thrust.toFixed(2), d: s.drag.toFixed(2) });
  return `${head}\n${(Object.entries(l.totals) as [LossKind, number][]).map(([k, v]) => `${lossLabel(k)}: ${v.toFixed(2)} m`).join('\n')}`;
}

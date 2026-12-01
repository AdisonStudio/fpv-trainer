import { t, tOr } from '../i18n/i18n';
import type { DrillChoice } from './drill-run';
import { drillById } from './drills';
import type { Check, DrillSide } from './types';

/** Display name of a drill (skill.<id>.name). */
export const drillName = (id: string): string => tOr(`skill.${id}.name`, id);
export const sideName = (side: DrillSide): string => t(`drill.side.${side}`);

/** "Hover hold" or "Circles and figure 8 (left)": the side only for drills that have sides. */
export function drillLabel(c: DrillChoice): string {
  const sided = (drillById(c.id)?.sides?.length ?? 0) > 1;
  return sided ? `${drillName(c.id)}（${sideName(c.side)}）` : drillName(c.id);
}

/** "Drift 0.42 m (< 1 m) ✓". */
export const checkText = (c: Check): string =>
  `${tOr(`drill.check.${c.id}`, c.id)} ${Number.isInteger(c.value) ? c.value : c.value.toFixed(2)}${c.unit.startsWith('/') ? '' : ' '}${c.unit}（${c.target}）${c.ok ? '✓' : '✗'}`;

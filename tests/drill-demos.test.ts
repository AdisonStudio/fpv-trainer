import { describe, expect, it } from 'vitest';
import { DrillRun } from '../src/drills/drill-run';
import { flyDrill } from '../src/drills/demo-pilot';
import { demoPlan } from '../src/drills/demo-plans';
import { DRILLS } from '../src/drills/drills';
import type { DrillSide } from '../src/drills/types';
import { SKILLS } from '../src/maneuvers/catalog';
import { ARENAS } from '../src/physics/arena';
import { CONFIG } from './helpers';

const config = { ...CONFIG, arena: ARENAS.grass };
function fly(id: string, side: DrillSide, mistake: string | null) {
  const run = DrillRun.of({ id, side }, config.arena.start)!;
  const { plan, style } = demoPlan(run.def.id, side, mistake);
  const demo = flyDrill(run, plan, style, config);
  return run.evaluate(demo.samples);
}
const cases = DRILLS.flatMap((d) => (d.sides ?? ['right' as const]).map((side) => [d.id, side] as const));
const mistakes = SKILLS.filter((s) => s.drill).flatMap((s) => s.planned!.mistakes.map((m) => [s.id, m] as const));

describe('drill demos', () => {
  it.each(cases)('the correct %s demo (%s) passes its own drill', (id, side) => {
    const r = fly(id, side, null);
    expect(r.checks.filter((c) => !c.ok).map((c) => `${c.id}=${c.value.toFixed(2)} (${c.target})`)).toEqual([]);
    expect(r.done && r.success).toBe(true);
  });

  it.each(mistakes)('the %s mistake "%s" does not pass', (id, mistake) => {
    const side: DrillSide = id === 'circle' && mistake === 'uneven' ? 'eight' : 'right';
    const r = fly(id, side, mistake);
    expect(r.success, JSON.stringify(r.checks.map((c) => [c.id, +c.value.toFixed(2), c.ok]))).toBe(false);
  });
});

import { hoverStick } from '../fc/command';
import { DRILL_MISTAKES, drillDemo, drillMistake } from '../drills/drill-demo';
import { DrillRun } from '../drills/drill-run';
import { sideFor } from '../drills/drills';
import { drillName } from '../drills/text';
import type { DrillDef } from '../drills/types';
import type { HasCourse, Skill, SkillRun } from './types';

/** A Level 1 drill as a skill: held mid-air at its start, judged by its course evaluation. */
export function drillSkill(def: DrillDef): Skill {
  return {
    id: def.id,
    level: 1,
    kind: 'path',
    name: () => drillName(def.id),
    modes: ['demo', 'practice'],
    sides: def.sides,
    suitability: 'full',
    mistakes: () => (DRILL_MISTAKES[def.id] ?? []).map((id) => ({ id, name: drillMistake(def.id, id)!.name, fails: true })),
    configure(ctx): SkillRun & HasCourse {
      const run = new DrillRun(def, sideFor(def, ctx.side), ctx.arena.start);
      const config = { drone: ctx.drone, arena: ctx.arena, fc: ctx.fc };
      return {
        start: { state: run.startState(), held: true, releaseThrottle: hoverStick(ctx.fc, ctx.drone) },
        judge: (samples) => ({ ...run.evaluate(samples), phase: null, flags: [], insights: [] }),
        demo: (mistake) => drillDemo(run, mistake, config),
        marks: () => run.marks(),
      };
    },
  };
}

import { BACKFLIP } from '../maneuvers/backflip';
import type { ManeuverDef } from '../maneuvers/types';
import { drillById } from '../drills/drills';
import { DRILL_MISTAKES } from '../drills/drill-demo';
import type { DrillDef } from '../drills/types';
import { drillSkill } from './drill-skill';
import { maneuverSkill } from './maneuver-skill';
import type { Level, Skill, SkillKind } from './types';

/**
 * Skill catalogue in five levels (after the FPV Freestyle Training Matrix; not an official
 * grading): the skill registry. An entry with a `skill` can be flown (its `maneuver`/`drill` are kept for
 * the code not yet moved to the contract); the others are planned and shown greyed out.
 * Nothing is locked: the order within a level is only a suggestion.
 */
export const LEVELS: readonly Level[] = [1, 2, 3, 4, 5];
export type { Level, SkillKind };

export interface SkillEntry {
  id: string;
  level: Level;
  kind: SkillKind;
  name: string; // FPV name; Level 1 drills are translated under skill.<id>.name
  maneuver: ManeuverDef | null;
  drill: DrillDef | null; // a Level 1 drill (maneuver null); neither = planned
  /** The flyable implementation of the skill contract; null = planned. */
  skill: Skill | null;
  /** Planned drills: translated description, success line and mistake versions (skill.<id>.*). */
  planned?: { mistakes: readonly string[] };
  sides?: boolean; // left and right are counted separately
  needsReference?: boolean; // community-defined: needs a reference video before it is built
}

const drill = (id: string, name: string, sides = false): SkillEntry =>
  ({ id, level: 1, kind: 'path', name, maneuver: null, drill: drillById(id), skill: drillSkill(drillById(id)!), planned: { mistakes: DRILL_MISTAKES[id] ?? [] }, sides });
const trick = (level: Level, kind: SkillKind, name: string, needsReference = false): SkillEntry =>
  ({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), level, kind, name, maneuver: null, drill: null, skill: null, needsReference });

export const SKILLS: readonly SkillEntry[] = [
  drill('hover', 'Hover hold'),
  drill('altitude', 'Altitude control'),
  drill('line', 'Straight line and stop'),
  drill('speed', 'Speed control'),
  drill('sideways', 'Sideways flight', true),
  drill('reverse', 'Reverse flight'),
  drill('turns', '90° / 180° turns', true),
  drill('circle', 'Circles and figure 8', true),
  drill('landing', 'Landing'),

  trick(2, 'rotation', 'Half Roll'),
  trick(2, 'rotation', 'Roll'),
  trick(2, 'rotation', 'Double Roll'),
  { id: BACKFLIP.id, level: 2, kind: 'rotation', name: BACKFLIP.name, maneuver: BACKFLIP, drill: null, skill: maneuverSkill(BACKFLIP, 2, 'rotation') },
  trick(2, 'rotation', 'Frontflip'),
  trick(2, 'rotation', 'Double Backflip'),
  trick(2, 'rotation', 'Half Yaw'),
  trick(2, 'rotation', 'Yaw Spin'),
  trick(2, 'mixed', 'Barrel Roll'),
  trick(2, 'mixed', 'Dive'),
  trick(2, 'mixed', 'Reverse Dive'),
  trick(2, 'mixed', 'Stall'),
  trick(2, 'mixed', 'Flare'),

  trick(3, 'mixed', 'Split-S'),
  trick(3, 'mixed', 'Reverse Split-S'),
  trick(3, 'mixed', 'Immelmann'),
  trick(3, 'mixed', 'Power Loop'),
  trick(3, 'path', 'Orbit'),
  trick(3, 'path', 'Reverse Orbit'),
  trick(3, 'mixed', 'Knife Edge'),
  trick(3, 'mixed', 'Tic-Toc'),
  trick(3, 'mixed', 'Rewind'),

  trick(4, 'rotation', 'Inverted Yaw Spin'),
  trick(4, 'mixed', 'Juicy Flick', true),
  trick(4, 'mixed', 'Matty Flip', true),
  trick(4, 'mixed', 'Rodeo Flip', true),
  trick(4, 'mixed', 'Hurricane Flip', true),
  trick(4, 'mixed', 'Coin Toss', true),
  trick(4, 'mixed', 'Laser Flip', true),

  trick(5, 'mixed', 'Trippy Spin', true),
  trick(5, 'mixed', "Rubik's Cube"),
  trick(5, 'mixed', 'Power Loop → Roll → Dive'),
  trick(5, 'mixed', 'Weak-side flow'),
];

export const skillsOf = (level: Level): readonly SkillEntry[] => SKILLS.filter((s) => s.level === level);
export const skillOf = (m: ManeuverDef | null): SkillEntry | null => (m ? SKILLS.find((s) => s.maneuver?.id === m.id) ?? null : null);

/** Every flyable skill, in level and suggested order. */
export const FLYABLE: readonly Skill[] = SKILLS.flatMap((s) => (s.skill ? [s.skill] : []));

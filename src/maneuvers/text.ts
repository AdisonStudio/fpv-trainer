import { tOr } from '../i18n/i18n';
import type { ManeuverDef, MistakeDef, PhaseDef } from './types';

/** Display text for a maneuver: the translation under maneuver.<id>.*, else the data's own text. */
export const maneuverName = (m: ManeuverDef): string => tOr(`maneuver.${m.id}.name`, m.name);
export const maneuverDescription = (m: ManeuverDef): string => tOr(`maneuver.${m.id}.description`, m.description);
export const phaseText = (m: ManeuverDef, p: PhaseDef, field: 'name' | 'goal' | 'left' | 'right'): string =>
  tOr(`maneuver.${m.id}.${p.id}.${field}`, p[field]);
export const mistakeName = (m: ManeuverDef, x: MistakeDef): string => tOr(`maneuver.${m.id}.mistake.${x.id}.name`, x.name);
export const mistakeHint = (m: ManeuverDef, x: MistakeDef): string => tOr(`maneuver.${m.id}.mistake.${x.id}.hint`, x.hint);

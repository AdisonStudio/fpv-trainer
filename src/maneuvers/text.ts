import { tOr } from '../i18n/i18n';
import type { ManeuverDef, PhaseDef } from './types';

/** Display text for a maneuver: the translation under maneuver.<id>.*, else the data's own text. */
export const maneuverName = (m: ManeuverDef): string => tOr(`maneuver.${m.id}.name`, m.name);
export const maneuverDescription = (m: ManeuverDef): string => tOr(`maneuver.${m.id}.description`, m.description);
export const phaseText = (m: ManeuverDef, p: PhaseDef, field: 'name' | 'goal' | 'left' | 'right'): string =>
  tOr(`maneuver.${m.id}.${p.id}.${field}`, p[field]);

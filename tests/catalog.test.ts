import { afterEach, describe, expect, it } from 'vitest';
import { LANGS, setLang, tOr } from '../src/i18n/i18n';
import { FLYABLE, LEVELS, SKILLS, skillById, skillsOf } from '../src/skills/catalog';

afterEach(() => setLang('zh-TW'));
const MISSING = '\u0000missing';

describe('skill catalogue', () => {
  it('has unique ids, every level filled, and every flyable maneuver listed once', () => {
    expect(new Set(SKILLS.map((s) => s.id)).size).toBe(SKILLS.length);
    for (const level of LEVELS) expect(skillsOf(level).length).toBeGreaterThan(0);
    expect(FLYABLE.map((s) => s.id)).toEqual(['hover', 'altitude', 'line', 'speed', 'sideways', 'reverse', 'turns', 'circle', 'landing', 'roll', 'double-roll', 'backflip', 'frontflip', 'double-backflip', 'half-yaw', 'yaw-spin']);
    expect(skillById('backflip')?.level).toBe(2);
    expect(skillsOf(1).map((s) => s.id)).toEqual(['hover', 'altitude', 'line', 'speed', 'sideways', 'reverse', 'turns', 'circle', 'landing']);
  });

  it.each(LANGS)('every planned Level 1 drill has its name, description, success line and versions in %s', (lang) => {
    setLang(lang);
    for (const s of SKILLS.filter((x) => x.planned)) {
      for (const key of ['name', 'desc', 'success', ...s.planned!.mistakes.map((m) => `mistake.${m}`)]) {
        expect(tOr(`skill.${s.id}.${key}`, MISSING), `${lang} skill.${s.id}.${key}`).not.toBe(MISSING);
      }
    }
  });
});

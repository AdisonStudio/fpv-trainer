import type { FlightMode } from '../fc/level';
import type { KeyValueStore } from '../input/profile-store';
import type { Attempt } from './attempts';
import { drillById } from '../drills/drills';

export const progressKeyOf = (skill: string, side: string, mode: FlightMode): string => `${skill}/${side}/${mode}`;

/** Per skill, side and flight mode: the last results and whether it has ever passed (spec 技巧分級). */
export interface SkillProgress {
  recent: boolean[]; // newest last, at most 10
  passed: boolean; // stays true once reached
}

export const PROGRESS_KEY = 'fpv-trainer.progress';
const KEEP = 10;

/** 3 in a row, 4 of the last 5, or 8 of the last 10 (8/10 always contains 3 in a row). */
export function passes(recent: readonly boolean[]): boolean {
  const last = (n: number) => recent.slice(-n);
  const hits = (n: number) => last(n).filter(Boolean).length;
  return (recent.length >= 3 && last(3).every(Boolean)) || (recent.length >= 5 && hits(5) >= 4) || (recent.length >= 10 && hits(10) >= 8);
}

/** The progress key of an attempt that counts (practice, flown here), else null. */
export function progressKey(a: Attempt): string | null {
  if (a.imported || a.mode !== 'practice') return null;
  const skill = a.drill?.id ?? a.maneuver?.id;
  if (!skill || (!a.drillResult && !a.evaluation)) return null;
  const mode: FlightMode = a.recording.samples[0]?.input.mode ?? 'acro';
  const side = a.drill && drillById(a.drill.id)?.sides ? a.drill.side : '';
  return progressKeyOf(skill, side, mode);
}

const valid = (v: unknown): v is SkillProgress =>
  typeof v === 'object' && v !== null && Array.isArray((v as SkillProgress).recent) && (v as SkillProgress).recent.every((x) => typeof x === 'boolean')
  && typeof (v as SkillProgress).passed === 'boolean';

/** Stored progress; records each counting attempt once. A damaged copy is reported and set aside. */
export class Progress {
  private data: Record<string, SkillProgress> = {};
  private recorded = new WeakSet<Attempt>();

  constructor(private readonly storage: KeyValueStore | null) {
    const raw = storage?.getItem(PROGRESS_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      for (const [k, v] of Object.entries(parsed)) if (valid(v)) this.data[k] = { recent: v.recent.slice(-KEEP), passed: v.passed };
    } catch (e) {
      console.warn('Saved progress unreadable; starting fresh (the old copy is kept aside).', e);
      storage?.setItem(`${PROGRESS_KEY}.invalid`, raw);
    }
  }

  get(key: string): SkillProgress | null {
    return this.data[key] ?? null;
  }

  /** Records `a` if it counts and is new; returns the progress of its skill (or null). */
  track(a: Attempt | null): SkillProgress | null {
    const key = a && progressKey(a);
    if (!a || !key) return null;
    if (!this.recorded.has(a)) {
      this.recorded.add(a);
      const ok = a.drillResult ? a.drillResult.success : !!a.evaluation?.passed;
      const p = this.data[key] ?? { recent: [], passed: false };
      const recent = [...p.recent, ok].slice(-KEEP);
      this.data[key] = { recent, passed: p.passed || passes(recent) };
      this.storage?.setItem(PROGRESS_KEY, JSON.stringify(this.data));
    }
    return this.data[key]!;
  }
}

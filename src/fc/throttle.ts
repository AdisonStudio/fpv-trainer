import { t } from '../i18n/i18n';
/** Throttle curve settings, all 0..1. Defaults give a straight line (output = stick). */
export interface ThrottleSettings {
  mid: number; // stick position where the curve flattens (Betaflight thr_mid)
  expo: number; // flattening around mid (Betaflight thr_expo)
  min: number; // output at stick 0
  max: number; // output at stick 1
}

export const DEFAULT_THROTTLE: ThrottleSettings = { mid: 0.5, expo: 0, min: 0, max: 1 };

/**
 * Stick → throttle output. Same shape as Betaflight's two quadratic Bézier segments through
 * (0,0) → (mid, mid) → (1,1), with the hover point at y = mid; then scaled into [min, max].
 * Betaflight samples this into a 12-point table; here it is evaluated exactly.
 */
export function throttleCurve(stick: number, s: ThrottleSettings): number {
  const x = Math.max(0, Math.min(1, stick));
  const hover = s.mid;
  let y: number;
  if (x <= s.mid) {
    const t = x / s.mid;
    const cp = hover * 0.5 * (1 + s.expo);
    y = 2 * (1 - t) * t * cp + t * t * hover;
  } else {
    const t = (x - s.mid) / (1 - s.mid);
    const cp = 1 + (hover - 1) * 0.5 * (1 + s.expo);
    y = (1 - t) ** 2 * hover + 2 * (1 - t) * t * cp + t * t;
  }
  return s.min + y * (s.max - s.min);
}

/** Stick position that gives `output` (the curve is monotonic); null if out of reach. */
export function stickFor(output: number, s: ThrottleSettings): number | null {
  if (output < throttleCurve(0, s) || output > throttleCurve(1, s)) return null;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (throttleCurve(mid, s) < output) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function throttleProblem(s: ThrottleSettings): string | null {
  const ok = (v: number, lo: number, hi: number) => Number.isFinite(v) && v >= lo && v <= hi;
  if (!ok(s.mid, 0.05, 0.95)) return t('throttle.mid');
  if (!ok(s.expo, 0, 1)) return t('throttle.expo');
  if (!ok(s.min, 0, 0.5) || !ok(s.max, 0.5, 1)) return t('throttle.minmax');
  return null;
}

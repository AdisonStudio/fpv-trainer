import { t } from '../i18n/i18n';
import { DEFAULT_DRONE } from './drone';
import type { FcSettings } from '../fc/command';
import { BETAFLIGHT_DEFAULT, LINEAR_PHASE2, rateProfileProblem, type AxisRates, type RateProfile } from '../fc/rates';
import { DEFAULT_THROTTLE, throttleProblem, type ThrottleSettings } from '../fc/throttle';

export const SETTINGS_VERSION = 1;
export const PROFILE_SLOTS = 3;

export interface CameraSettings {
  uptiltDeg: number; // 0..60
  fovDeg: number; // horizontal, 70..150
}

/** Everything the pilot tunes; saved locally and exported/imported as JSON. */
export interface UserSettings {
  version: number;
  rateProfiles: RateProfile[]; // exactly PROFILE_SLOTS
  activeProfile: number;
  throttle: ThrottleSettings;
  camera: CameraSettings;
}

export const DEFAULT_SETTINGS: UserSettings = {
  version: SETTINGS_VERSION,
  rateProfiles: [BETAFLIGHT_DEFAULT, LINEAR_PHASE2, { ...BETAFLIGHT_DEFAULT, name: 'Custom' }],
  activeProfile: 0,
  throttle: DEFAULT_THROTTLE,
  camera: { uptiltDeg: DEFAULT_DRONE.cameraUptiltDeg, fovDeg: 120 },
};

export const activeFc = (s: UserSettings): FcSettings => ({ rates: s.rateProfiles[s.activeProfile]!, throttle: s.throttle });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number => (typeof v === 'number' ? v : Number.NaN);

function axisFrom(v: unknown): AxisRates {
  const o = isObj(v) ? v : {};
  return { center: num(o.center), max: num(o.max), expo: num(o.expo) };
}

function profileFrom(v: unknown, i: number): RateProfile | string {
  if (!isObj(v)) return t('settings.profileFormat', { n: i + 1 });
  const p: RateProfile = {
    name: typeof v.name === 'string' ? v.name.slice(0, 40) : `Profile ${i + 1}`,
    type: v.type as RateProfile['type'],
    roll: axisFrom(v.roll), pitch: axisFrom(v.pitch), yaw: axisFrom(v.yaw),
  };
  const problem = rateProfileProblem(p);
  return problem ? t('settings.profileProblem', { n: i + 1, problem }) : p;
}

/** Parses untrusted data (storage or an imported file). Returns settings or the reason it is unusable. */
export function validateSettings(v: unknown): UserSettings | string {
  if (!isObj(v)) return t('settings.notObject');
  if (v.version !== SETTINGS_VERSION) return t('settings.version', { got: String(v.version), need: SETTINGS_VERSION });
  if (!Array.isArray(v.rateProfiles) || v.rateProfiles.length !== PROFILE_SLOTS) return t('settings.profileCount', { n: PROFILE_SLOTS });
  const profiles: RateProfile[] = [];
  for (const [i, raw] of v.rateProfiles.entries()) {
    const p = profileFrom(raw, i);
    if (typeof p === 'string') return p;
    profiles.push(p);
  }
  const active = num(v.activeProfile);
  if (!Number.isInteger(active) || active < 0 || active >= PROFILE_SLOTS) return t('settings.activeRange');
  const raw = isObj(v.throttle) ? v.throttle : {};
  const throttle: ThrottleSettings = { mid: num(raw.mid), expo: num(raw.expo), min: num(raw.min), max: num(raw.max) };
  const tp = throttleProblem(throttle);
  if (tp) return tp;
  const c = isObj(v.camera) ? v.camera : {};
  const camera: CameraSettings = { uptiltDeg: num(c.uptiltDeg), fovDeg: num(c.fovDeg) };
  if (!(camera.uptiltDeg >= 0 && camera.uptiltDeg <= 60)) return t('settings.uptilt');
  if (!(camera.fovDeg >= 70 && camera.fovDeg <= 150)) return t('settings.fov');
  return { version: SETTINGS_VERSION, rateProfiles: profiles, activeProfile: active, throttle, camera };
}

export const exportSettings = (s: UserSettings): string => JSON.stringify(s, null, 2);

export function importSettings(text: string): UserSettings {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    throw new Error(t('settings.badJson', { reason: e instanceof Error ? e.message : String(e) }));
  }
  const result = validateSettings(parsed);
  if (typeof result === 'string') throw new Error(t('settings.unusable', { reason: result }));
  return result;
}


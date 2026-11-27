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
  rateProfiles: [BETAFLIGHT_DEFAULT, LINEAR_PHASE2, { ...BETAFLIGHT_DEFAULT, name: '自訂' }],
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
  if (!isObj(v)) return `rate profile ${i + 1} 格式錯誤`;
  const p: RateProfile = {
    name: typeof v.name === 'string' ? v.name.slice(0, 40) : `Profile ${i + 1}`,
    type: v.type as RateProfile['type'],
    roll: axisFrom(v.roll), pitch: axisFrom(v.pitch), yaw: axisFrom(v.yaw),
  };
  const problem = rateProfileProblem(p);
  return problem ? `rate profile ${i + 1}：${problem}` : p;
}

/** Parses untrusted data (storage or an imported file). Returns settings or the reason it is unusable. */
export function validateSettings(v: unknown): UserSettings | string {
  if (!isObj(v)) return '不是設定物件';
  if (v.version !== SETTINGS_VERSION) return `版本 ${String(v.version)} 不支援（需要 ${SETTINGS_VERSION}）`;
  if (!Array.isArray(v.rateProfiles) || v.rateProfiles.length !== PROFILE_SLOTS) return `需要 ${PROFILE_SLOTS} 組 rate profile`;
  const profiles: RateProfile[] = [];
  for (const [i, raw] of v.rateProfiles.entries()) {
    const p = profileFrom(raw, i);
    if (typeof p === 'string') return p;
    profiles.push(p);
  }
  const active = num(v.activeProfile);
  if (!Number.isInteger(active) || active < 0 || active >= PROFILE_SLOTS) return 'activeProfile 超出範圍';
  const t = isObj(v.throttle) ? v.throttle : {};
  const throttle: ThrottleSettings = { mid: num(t.mid), expo: num(t.expo), min: num(t.min), max: num(t.max) };
  const tp = throttleProblem(throttle);
  if (tp) return tp;
  const c = isObj(v.camera) ? v.camera : {};
  const camera: CameraSettings = { uptiltDeg: num(c.uptiltDeg), fovDeg: num(c.fovDeg) };
  if (!(camera.uptiltDeg >= 0 && camera.uptiltDeg <= 60)) return '鏡頭角度需介於 0–60°';
  if (!(camera.fovDeg >= 70 && camera.fovDeg <= 150)) return 'FOV 需介於 70–150°';
  return { version: SETTINGS_VERSION, rateProfiles: profiles, activeProfile: active, throttle, camera };
}

export const exportSettings = (s: UserSettings): string => JSON.stringify(s, null, 2);

export function importSettings(text: string): UserSettings {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    throw new Error(`不是有效的 JSON：${e instanceof Error ? e.message : String(e)}`);
  }
  const result = validateSettings(parsed);
  if (typeof result === 'string') throw new Error(`設定檔無法使用：${result}`);
  return result;
}


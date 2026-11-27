import type { KeyValueStore } from '../input/profile-store';
import { DEFAULT_SETTINGS, exportSettings, validateSettings, type UserSettings } from './settings';

export const SETTINGS_KEY = 'fpv-trainer.settings';

export type SettingsLoad = { settings: UserSettings; problem: string | null };

/** Loads saved settings; a damaged copy is kept under `<key>.invalid` and defaults are used. */
export function loadSettings(storage: KeyValueStore): SettingsLoad {
  const text = storage.getItem(SETTINGS_KEY);
  if (text === null) return { settings: DEFAULT_SETTINGS, problem: null };
  let reason: string;
  try {
    const result = validateSettings(JSON.parse(text));
    if (typeof result !== 'string') return { settings: result, problem: null };
    reason = result;
  } catch (e) {
    reason = `JSON 解析失敗：${e instanceof Error ? e.message : String(e)}`;
  }
  storage.setItem(`${SETTINGS_KEY}.invalid`, text);
  return { settings: DEFAULT_SETTINGS, problem: `儲存的設定無效（${reason}），已改用預設值；原始資料保留在 ${SETTINGS_KEY}.invalid` };
}

export const saveSettings = (storage: KeyValueStore, s: UserSettings): void => storage.setItem(SETTINGS_KEY, exportSettings(s));

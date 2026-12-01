import { t } from '../i18n/i18n';
import { validateProfile, type Profile } from './profile';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type LoadResult =
  | { status: 'none' }
  | { status: 'ok'; profile: Profile }
  | { status: 'invalid'; reason: string; backupKey: string };

const PREFIX = 'fpv-trainer.profile:';
const LAST_DEVICE_KEY = 'fpv-trainer.last-device';

export const profileKey = (deviceId: string): string => PREFIX + deviceId;

/** Local-only profile persistence keyed by device id. Storage errors propagate to the caller. */
export class ProfileStore {
  constructor(private readonly storage: KeyValueStore) {}

  load(deviceId: string): LoadResult {
    const key = profileKey(deviceId);
    const text = this.storage.getItem(key);
    if (text === null) return { status: 'none' };
    let parsed: unknown;
    let reason: string | null = null;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      reason = t('input.jsonFailed', { reason: error instanceof Error ? error.message : String(error) });
    }
    if (reason === null) {
      const result = validateProfile(parsed);
      if (typeof result !== 'string' && result.deviceId === deviceId) return { status: 'ok', profile: result };
      reason = typeof result === 'string' ? result : `profile belongs to ${result.deviceId}`;
    }
    // Keep the original text so nothing is lost when the user recalibrates.
    const backupKey = `${key}.invalid`;
    this.storage.setItem(backupKey, text);
    return { status: 'invalid', reason, backupKey };
  }

  save(profile: Profile): void {
    const checked = validateProfile(profile);
    if (typeof checked === 'string') throw new Error(t('input.saveRefused', { reason: checked }));
    this.storage.setItem(profileKey(profile.deviceId), JSON.stringify(profile));
    this.storage.setItem(LAST_DEVICE_KEY, profile.deviceId);
  }

  /** Deletes the saved profile; the device then needs calibration again. */
  remove(deviceId: string): void {
    this.storage.removeItem(profileKey(deviceId));
  }

  lastDevice(): string | null {
    return this.storage.getItem(LAST_DEVICE_KEY);
  }
}

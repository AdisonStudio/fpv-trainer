import { Synth } from '../audio/synth';
import type { KeyValueStore } from '../input/profile-store';
import { byId, errorText, h } from './dom';

const KEY = 'fpv-trainer.sound';

/** Mute button + volume in the top bar; remembers the choice locally; unlocks audio on first gesture. */
export function createSoundControls(storage: KeyValueStore | null, report: (msg: string) => void): Synth {
  const synth = new Synth();
  let prefs = { enabled: true, volume: 0.6 };
  const saved = storage?.getItem(KEY);
  if (saved) {
    try {
      const p = JSON.parse(saved) as Partial<typeof prefs>;
      if (typeof p.enabled === 'boolean' && typeof p.volume === 'number') prefs = { enabled: p.enabled, volume: p.volume };
    } catch (e) {
      report(`音效設定無法讀取，已用預設值（${errorText(e)}）`);
    }
  }
  const button = h('button', { title: '音效開關' });
  const volume = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: prefs.volume, title: '音量' });
  volume.style.width = '70px';
  const sync = () => {
    button.textContent = prefs.enabled ? '🔊 音效' : '🔇 靜音';
    synth.setEnabled(prefs.enabled);
    synth.setVolume(prefs.volume);
    storage?.setItem(KEY, JSON.stringify(prefs));
  };
  button.addEventListener('click', () => {
    prefs.enabled = !prefs.enabled;
    sync();
  });
  volume.addEventListener('input', () => {
    prefs.volume = Number(volume.value);
    sync();
  });
  byId('sound-controls').append(button, volume);
  let failed = false;
  const unlock = () => {
    if (failed) return;
    try {
      synth.unlock();
      sync();
    } catch (e) {
      failed = true;
      report(errorText(e));
    }
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  sync();
  return synth;
}

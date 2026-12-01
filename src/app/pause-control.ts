import type { Display } from './display';
import { isTyping } from './view-controls';

/**
 * P: pauses/resumes the live simulation; during a replay it plays/pauses the replay instead.
 * A pause only freezes time — arm state and settings are untouched.
 */
export function createPauseKey(display: Display): { readonly paused: boolean } {
  const state = { paused: false };
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyP' || isTyping(e) || e.repeat) return;
    if (display.playback) display.playback.togglePlay();
    else state.paused = !state.paused;
  });
  return state;
}

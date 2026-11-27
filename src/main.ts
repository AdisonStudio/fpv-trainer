import { startApp } from './app/app';
import { InputController } from './app/input-controller';
import { DUMMY_PROFILE, DummyInputSource } from './input/dummy-source';
import { GamepadInputSource } from './input/gamepad-source';
import { ProfileStore } from './input/profile-store';
import { ScriptedInputSource } from './input/scripted-source';
import { byId } from './ui/dom';
import './style.css';

// ?input=dummy / dummy-flight run scripted fake sticks (no hardware) for layout checks only.
const mode = new URLSearchParams(location.search).get('input');
const now = () => performance.now();
const dummy = mode === 'dummy' || mode === 'dummy-flight';
const input = dummy
  ? new InputController(mode === 'dummy' ? new DummyInputSource(now) : new ScriptedInputSource(now), null, DUMMY_PROFILE)
  : new InputController(new GamepadInputSource(), new ProfileStore(localStorage));
byId('dummy-banner').hidden = !dummy;

try {
  startApp(input, dummy ? null : localStorage); // dummy mode never touches saved settings
} catch (error) {
  const fatal = byId('fatal');
  fatal.hidden = false;
  fatal.textContent = `無法啟動：${error instanceof Error ? error.message : String(error)}`;
  throw error;
}

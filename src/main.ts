import { startApp } from './app/app';
import { InputController } from './input/input-controller';
import { DUMMY_PROFILE, DummyInputSource } from './input/dummy-source';
import { GamepadInputSource } from './input/gamepad-source';
import { ProfileStore } from './input/profile-store';
import { ScriptedInputSource } from './input/scripted-source';
import { applyStatic, detectLang, getLang, setLang, t } from './i18n/i18n';
import { createAbout } from './ui/about';
import { createSponsor } from './ui/sponsor';
import { byId } from './ui/dom';
import { LANG_KEY } from './ui/lang-control';
import { startsAtOnce, syncUrl } from './ui/url-state';
import { createTracking } from './analytics/consent';
import { loadGa4 } from './analytics/ga4';
import { GA_MEASUREMENT_ID } from './config/analytics';
import { createConsentBanner } from './ui/consent-banner';
import { FEEDBACK } from './config/feedback';
import { RecentErrors } from './feedback/recent-errors';
import { diagnosticsText, prefillUrl } from './feedback/report';
import { STICK_MODE_KEY } from './ui/stick-mode-control';

const dummyMode = () => ['dummy', 'dummy-flight'].includes(new URLSearchParams(location.search).get('input') ?? '');
import './style.css';

// Language first: every panel is built once, in the chosen language.
let storage: Storage | null = null;
let saved: string | null = null;
try {
  storage = localStorage;
  saved = storage.getItem(LANG_KEY);
} catch (error) {
  console.warn('Saved language unavailable (storage blocked); using the browser language.', error);
}
setLang(detectLang(saved, new URLSearchParams(location.search).get('lang'), navigator.languages));
applyStatic(document);
syncUrl({ lang: getLang() }); // ?lang=zh → ?lang=zh-TW; a shared link keeps the language
const tracking = createTracking(GA_MEASUREMENT_ID, dummyMode() ? null : storage, location, loadGa4);
const openHelp = createAbout(storage, !startsAtOnce(location.search), tracking); // a link that plays at once is not interrupted
const errors = new RecentErrors();
errors.listen(window);
const reportLink = (form: string) => prefillUrl(form, FEEDBACK.diagnosticsEntry, diagnosticsText(t('feedback.auto'), {
  url: location.href, version: __APP_VERSION__, lang: getLang(), stickMode: storage?.getItem(STICK_MODE_KEY) ?? '2',
  userAgent: navigator.userAgent, viewport: `${innerWidth}×${innerHeight}`, errors: errors.all,
}));
createSponsor(openHelp, { withFiles: () => reportLink(FEEDBACK.withFiles), plain: () => reportLink(FEEDBACK.form) });
createConsentBanner(tracking, () => openHelp('about'));

// ?input=dummy / dummy-flight run scripted fake sticks (no hardware) for layout checks only.
const mode = new URLSearchParams(location.search).get('input');
const now = () => performance.now();
const dummy = mode === 'dummy' || mode === 'dummy-flight';
const input = dummy
  ? new InputController(mode === 'dummy' ? new DummyInputSource(now) : new ScriptedInputSource(now), null, DUMMY_PROFILE)
  : new InputController(new GamepadInputSource(), new ProfileStore(localStorage));
byId('dummy-banner').hidden = !dummy;

try {
  startApp(input, dummy ? null : localStorage, tracking.analytics); // dummy mode never touches saved settings
} catch (error) {
  const fatal = byId('fatal');
  fatal.hidden = false;
  fatal.textContent = t('error.startup', { reason: error instanceof Error ? error.message : String(error) });
  throw error;
}

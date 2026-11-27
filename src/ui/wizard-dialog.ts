import type { InputController, InputSnapshot } from '../app/input-controller';
import { STICK_CHANNELS } from '../input/types';
import { FULL_TRAVEL, STEP_PROMPT, WIZARD_STEPS, type WizardStep } from '../input/wizard';
import { armText } from './controller-panel';
import { byId, guarded, h, setText } from './dom';

const STEP_LABEL: Record<WizardStep, string> = {
  range: '全行程', center: '置中', throttle: 'Throttle', yaw: 'Yaw', pitch: 'Pitch', roll: 'Roll', arm: 'Arm', confirm: '確認',
};

/** Modal calibration wizard; mirrors CalibrationWizard state, only "下一步" advances. */
export function createWizardDialog(input: InputController): (snap: InputSnapshot) => void {
  const dialog = byId<HTMLDialogElement>('wizard');
  const error = h('div', { class: 'err' });
  const run = (fn: () => void) => guarded((m) => setText(error, m), fn)();
  const steps = h('div', { class: 'steps' });
  const prompt = h('p', { class: 'prompt' });
  const status = h('p');
  const detail = h('div', { class: 'axes' });
  const summary = h('p', { class: 'muted' });
  const redo = h('button', { onclick: () => run(() => input.wizardRedo()) }, '重做此步');
  const next = h('button', { onclick: () => run(() => input.wizardNext()) }, '下一步');
  const save = h('button', { onclick: () => run(() => input.saveCalibration()) }, '保存');
  const cancel = h('button', { onclick: () => run(() => input.cancelCalibration()) }, '取消');
  dialog.append(h('h2', {}, '遙控器校正'), steps, prompt, status, detail, summary, error, h('div', { class: 'actions' }, cancel, redo, next, save));
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault(); // Esc: cancel explicitly so state and UI stay in step
    run(() => input.cancelCalibration());
  });
  let shownStep: WizardStep | null = null;

  return (snap) => {
    const w = snap.wizard;
    if (!w) {
      if (dialog.open) dialog.close();
      shownStep = null;
      return;
    }
    if (!dialog.open) dialog.showModal();
    if (w.step !== shownStep) {
      shownStep = w.step;
      setText(error, '');
      steps.replaceChildren(...WIZARD_STEPS.map((s, i) =>
        h('span', { class: s === w.step ? 'cur' : i < w.stepNumber - 1 ? 'done' : '' }, `${i + 1}. ${STEP_LABEL[s]}`)));
      setText(prompt, STEP_PROMPT[w.step]);
    }
    setText(status, snap.error ? `${w.status}　⚠ ${snap.error}` : w.status);
    const raw = snap.raw?.axes ?? [];
    const f = snap.frame;
    if (w.step === 'confirm' && f) {
      const pct = (v: number) => `${Math.round(v * 100)}%`;
      detail.replaceChildren(
        ...STICK_CHANNELS.map((n) => h('div', { class: 'axis' }, n, h('span', {}, pct(f[n])))),
        h('div', { class: 'axis' }, 'arm', h('span', {}, f.arm ? 'ON' : 'OFF')),
      );
    } else detail.replaceChildren(...raw.map((v, i) => {
      const travel = w.travel[i] ?? 0;
      const text = w.step === 'range' ? `行程 ${travel.toFixed(2)}${travel >= FULL_TRAVEL ? ' ✓' : ''}` : v.toFixed(3);
      return h('div', { class: 'axis' }, `axis ${i}`, h('span', {}, text));
    }));
    const parts = STICK_CHANNELS.map((n) => {
      const a = w.assigned[n];
      return `${n}: ${a ? `axis ${a.index}${a.inverted ? ' 反向' : ''}` : '—'}`;
    });
    setText(summary, `${parts.join('　')}　arm: ${armText(w.arm)}${w.step === 'confirm' ? '　（上方為校正後讀數：推右、推上應為正值）' : ''}`);
    next.disabled = !w.canAdvance;
    next.hidden = w.step === 'confirm';
    save.hidden = w.step !== 'confirm';
    save.disabled = snap.error !== null;
    redo.hidden = w.step === 'range' || w.step === 'confirm';
  };
}

import { PROFILE_VERSION, validateProfile, type ArmBinding, type Profile } from './profile';
import { STICK_CHANNELS, type RawSample, type StickChannel } from './types';
import { ArmDetector, PushDetector, StillnessDetector, type PushStatus } from './wizard-detect';

export const WIZARD_STEPS = ['range', 'center', 'throttle', 'yaw', 'pitch', 'roll', 'arm', 'confirm'] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];
export const FULL_TRAVEL = 1.0; // raw units (of 2.0) counted as "moved through full travel"
const NEEDED_AXES = 4;

export const STEP_PROMPT: Record<WizardStep, string> = {
  range: '兩支搖桿各繞最大圈數次：油門推到最高與最低，左右都推到底。',
  center: '放開搖桿讓 yaw、pitch、roll 回中，油門拉到最低，保持靜止。',
  throttle: '油門（左桿）推到最高並維持，再拉回最低。',
  yaw: 'Yaw（左桿）往右推到底並維持，再放回中間。',
  pitch: 'Pitch（右桿）往上推到底並維持，再放回中間。',
  roll: 'Roll（右桿）往右推到底並維持，再放回中間。',
  arm: '確認 arm 開關在 OFF，切到 ON，再切回 OFF（Pocket 建議用 SA）。',
  confirm: '動搖桿確認方向與 arm 狀態，正確就按「保存」。',
};

export interface WizardView {
  step: WizardStep;
  stepNumber: number; // 1-based
  canAdvance: boolean;
  status: string;
  travel: number[]; // max - min per axis
  assigned: Partial<Record<StickChannel, { index: number; inverted: boolean }>>;
  arm: ArmBinding | null;
}

function describePush(s: PushStatus): string {
  switch (s.kind) {
    case 'idle': return '等待推桿…';
    case 'holding': return `偵測到 axis ${s.index}，請維持…`;
    case 'ambiguous': return `同時動到 axis ${s.others.join(', ')}：請只推一個方向。`;
    case 'taken': return `axis ${s.index} 已指派給 ${s.owner}，請推正確的方向。`;
    case 'release': return `已偵測 axis ${s.index}${s.inverted ? '（反向）' : ''}，請放回。`;
    case 'done': return `完成：axis ${s.index}${s.inverted ? '（反向）' : ''}。按「下一步」。`;
  }
}

/** Step-by-step calibration. Pure: feed samples with a timestamp, advance with next(). */
export class CalibrationWizard {
  private stepIndex = 0;
  private min: number[] = [];
  private max: number[] = [];
  private rest: number[] | null = null;
  private assigned: WizardView['assigned'] = {};
  private arm: ArmBinding | null = null;
  private still = new StillnessDetector();
  private push: PushDetector | null = null;
  private armDetector: ArmDetector | null = null;
  private ready = false;
  private status = '等待輸入…';

  constructor(readonly deviceId: string) {}

  get step(): WizardStep {
    return WIZARD_STEPS[this.stepIndex]!;
  }

  feed(sample: RawSample, now: number): void {
    const axes = sample.axes;
    if (this.min.length !== axes.length) {
      this.min = [...axes];
      this.max = [...axes];
    }
    axes.forEach((v, i) => {
      this.min[i] = Math.min(this.min[i]!, v);
      this.max[i] = Math.max(this.max[i]!, v);
    });
    const step = this.step;
    if (step === 'range') {
      const moved = this.travel().filter((t) => t >= FULL_TRAVEL).length;
      this.ready = moved >= NEEDED_AXES;
      this.status = `已偵測 ${moved} 軸完整行程（需要 ${NEEDED_AXES}）。`;
    } else if (step === 'center') {
      if (this.ready) return;
      if (this.still.feed(axes, now)) {
        this.rest = [...axes];
        this.ready = true;
        this.status = '已記錄中點與油門最低值。按「下一步」。';
      } else this.status = '等待靜止 0.5 秒…';
    } else if (this.push) {
      const result = this.push.feed(axes, this.min, this.max, now);
      this.status = describePush(result);
      if (result.kind === 'done') {
        this.assigned[step as StickChannel] = { index: result.index, inverted: result.inverted };
        this.ready = true;
      }
    } else if (this.armDetector && !this.arm) {
      this.arm = this.armDetector.feed(sample, now);
      this.ready = this.arm !== null;
      this.status = this.arm
        ? `arm 綁定到 ${this.arm.kind === 'button' ? 'button' : 'axis'} ${this.arm.index}。按「下一步」。`
        : this.armDetector.sawOn ? '已偵測 ON，請切回 OFF…' : '等待 arm 開關切換…';
    }
  }

  next(): void {
    if (!this.ready || this.step === 'confirm') return;
    this.stepIndex += 1;
    this.enter();
  }

  /** Restart the current step (e.g. after an ambiguous push). */
  redo(): void {
    const step = this.step;
    if (step === 'center') this.rest = null;
    if ((STICK_CHANNELS as readonly string[]).includes(step)) delete this.assigned[step as StickChannel];
    if (step === 'arm') this.arm = null;
    this.enter();
  }

  view(): WizardView {
    return {
      step: this.step,
      stepNumber: this.stepIndex + 1,
      canAdvance: this.ready,
      status: this.status,
      travel: this.travel(),
      assigned: { ...this.assigned },
      arm: this.arm,
    };
  }

  /** The finished profile; throws when calibration is incomplete or inconsistent. */
  profile(): Profile {
    const rest = this.rest;
    if (!rest || !this.arm || this.step !== 'confirm') throw new Error('校正尚未完成');
    const ranges = rest.map((center, i) => ({ min: this.min[i]!, center, max: this.max[i]! }));
    const channel = (name: StickChannel) => {
      const a = this.assigned[name];
      if (!a) throw new Error(`${name} 尚未指派`);
      return { index: a.index, ...ranges[a.index]!, inverted: a.inverted };
    };
    const result = validateProfile({
      version: PROFILE_VERSION,
      deviceId: this.deviceId,
      axisRanges: ranges,
      channels: Object.fromEntries(STICK_CHANNELS.map((n) => [n, channel(n)])),
      arm: this.arm,
      deadzone: 0,
    });
    if (typeof result === 'string') throw new Error(`校正結果無效：${result}`);
    return result;
  }

  private travel(): number[] {
    return this.min.map((lo, i) => this.max[i]! - lo);
  }

  private enter(): void {
    const step = this.step;
    this.ready = step === 'confirm';
    this.status = step === 'confirm' ? '請確認後保存。' : '等待輸入…';
    this.still = new StillnessDetector();
    this.push = null;
    this.armDetector = null;
    if ((STICK_CHANNELS as readonly string[]).includes(step) && this.rest) {
      const owners = new Map(Object.entries(this.assigned).map(([name, a]) => [a.index, name]));
      this.push = new PushDetector(this.rest, owners);
    } else if (step === 'arm') {
      this.armDetector = new ArmDetector(Object.values(this.assigned).map((a) => a.index));
    }
  }
}

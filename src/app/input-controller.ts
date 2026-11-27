import { ArmGate, type GateState } from '../input/arm-gate';
import { MAX_DEADZONE, withChannel, type AxisCal, type Profile } from '../input/profile';
import type { ProfileStore } from '../input/profile-store';
import { RateMeter, type RateReading } from '../input/rate-meter';
import { toControlFrame } from '../input/to-control-frame';
import type { ControlFrame, DeviceInfo, InputSource, RawSample, StickChannel } from '../input/types';
import { CalibrationWizard, type WizardView } from '../input/wizard';

export type Connection = 'Disconnected' | 'Connected' | 'Calibrating' | 'Ready' | 'Error';

export interface InputSnapshot {
  connection: Connection;
  devices: DeviceInfo[];
  selected: string | null;
  everConnected: boolean;
  raw: RawSample | null;
  frame: ControlFrame | null; // calibrated stick positions (for display)
  flight: ControlFrame | null; // what the simulator may use (gated)
  gate: GateState;
  rate: RateReading | null;
  wizard: WizardView | null;
  profile: Profile | null;
  error: string | null; // shown to the user with what to do next
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Owns device choice, profile, calibration and the arm gate. No DOM access. */
export class InputController {
  private selected: string | null = null;
  private everConnected = false;
  private profile: Profile | null = null;
  private wizard: CalibrationWizard | null = null;
  private error: string | null = null;
  private readonly rate = new RateMeter();
  private readonly gate = new ArmGate();

  constructor(
    private readonly source: InputSource,
    private readonly store: ProfileStore | null, // null: fixed profile (dummy mode)
    private readonly fixedProfile: Profile | null = null,
  ) {}

  selectDevice(id: string | null): void {
    this.selected = id;
    this.source.select(id);
    this.wizard = null;
    this.error = null;
    this.rate.reset();
    this.profile = this.fixedProfile;
    if (id && this.store) {
      const result = this.store.load(id);
      if (result.status === 'ok') this.profile = result.profile;
      if (result.status === 'invalid') {
        this.error = `設定檔無效（${result.reason}）。原始資料已保留在 ${result.backupKey}，請重新校正。`;
      }
    }
  }

  startCalibration(): void {
    if (this.selected) this.wizard = new CalibrationWizard(this.selected);
  }

  cancelCalibration(): void {
    this.wizard = null;
  }

  wizardNext(): void {
    this.wizard?.next();
  }

  wizardRedo(): void {
    this.wizard?.redo();
  }

  saveCalibration(): void {
    if (!this.wizard) return;
    this.apply(this.wizard.profile());
    this.wizard = null;
  }

  editChannel(name: StickChannel, change: Partial<Pick<AxisCal, 'index' | 'inverted'>>): void {
    if (!this.profile) return;
    const next = withChannel(this.profile, name, change);
    if (typeof next === 'string') throw new Error(`無法修改 ${name}：${next}`);
    this.apply(next);
  }

  setDeadzone(value: number): void {
    if (!this.profile) return;
    this.apply({ ...this.profile, deadzone: Math.max(0, Math.min(MAX_DEADZONE, value)) });
  }

  clearCalibration(): void {
    if (!this.selected || !this.store) return;
    this.store.remove(this.selected);
    this.profile = null;
  }

  /**
   * Fast poll (every ~4 ms, independent of the display) so the update-rate reading and the
   * calibration timers see every device sample, not just one per rendered frame.
   */
  poll(now: number): RawSample | null {
    const raw = this.source.poll();
    if (raw) {
      this.everConnected = true;
      this.rate.observe(raw.t, now);
      this.wizard?.feed(raw, now);
    }
    return raw;
  }

  tick(now: number, pageActive: boolean): InputSnapshot {
    const devices = this.source.listDevices();
    if (this.selected === null) this.autoSelect(devices);
    const raw = this.poll(now);
    let frame: ControlFrame | null = null;
    let frameError: string | null = null;
    // While calibrating, only the confirm step previews the new profile; flight stays blocked.
    let active = this.profile;
    if (this.wizard) {
      active = null;
      if (this.wizard.step === 'confirm') {
        try {
          active = this.wizard.profile();
        } catch (e) {
          frameError = `${message(e)}。請按「取消」後重新校正。`;
        }
      }
    }
    if (raw && active) {
      try {
        frame = toControlFrame(raw, active, now);
      } catch (e) {
        frameError = `${message(e)}。裝置回報的軸或按鈕少於校正時，請重新校正。`;
      }
    }
    const connection: Connection = !raw
      ? 'Disconnected'
      : this.wizard ? 'Calibrating'
      : frameError || this.error ? 'Error'
      : frame ? 'Ready' : 'Connected';
    const gate = this.gate.update({ frame, connected: raw !== null, calibrated: frame !== null && !this.wizard, pageActive });
    return {
      connection, devices, raw, frame, gate,
      selected: this.selected,
      everConnected: this.everConnected,
      flight: frame && !this.wizard ? ArmGate.apply(frame, gate) : null,
      rate: raw ? this.rate.reading(now) : null,
      wizard: this.wizard?.view() ?? null,
      profile: this.profile,
      error: frameError ?? this.error,
    };
  }

  private apply(profile: Profile): void {
    this.store?.save(profile);
    this.profile = profile;
    this.error = null;
  }

  private autoSelect(devices: DeviceInfo[]): void {
    const last = this.store?.lastDevice();
    const remembered = devices.find((d) => d.id === last);
    if (remembered) this.selectDevice(remembered.id);
    else if (devices.length === 1) this.selectDevice(devices[0]!.id);
  }
}

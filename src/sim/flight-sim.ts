import { thrustN, type DroneSpec, collisionRadiusM } from '../config/drone';
import { rateTarget, type LinearRates } from '../fc/rates';
import type { ControlFrame } from '../input/types';
import { DEG, scale } from '../math/vec3';
import type { Arena } from '../physics/arena';
import { restingAt, type DroneState } from '../physics/state';
import { step, STEP_MS } from '../physics/step';
import type { InputTimeline } from './input-timeline';
import type { FlightSample } from './sample';

export interface SimConfig {
  drone: DroneSpec;
  arena: Arena;
  rates: LinearRates;
}

/** Fixed-step simulation clock. Advancing in any chunk size gives identical results. */
export class FlightSim {
  private time = 0;
  private state: DroneState;
  private sample: FlightSample;

  constructor(
    private config: SimConfig,
    private readonly onSample: (s: FlightSample) => void = () => {},
  ) {
    this.state = this.startState();
    this.sample = this.makeSample(this.state, { t: 0, roll: 0, pitch: 0, yaw: 0, throttle: 0, arm: false, mode: 'acro' });
  }

  get now(): number {
    return this.time;
  }

  get latest(): FlightSample {
    return this.sample;
  }

  /** Runs every whole step up to `until` ms using the inputs in effect at each step. */
  advanceTo(until: number, inputs: InputTimeline): void {
    while (this.time + STEP_MS <= until) {
      const input = inputs.at(this.time);
      const target = rateTarget(input, this.config.rates);
      const thrust = input.arm ? thrustN(this.config.drone, input.throttle) : 0;
      this.state = step(this.state, { rateTarget: target, thrust }, this.config.drone, this.config.arena);
      this.time += STEP_MS;
      this.sample = this.makeSample(this.state, input);
      this.onSample(this.sample);
    }
  }

  /** Back to the start pad. Settings changes take effect here (and immediately for rates). */
  reset(config: SimConfig = this.config): void {
    this.config = config;
    this.time = 0;
    this.state = this.startState();
    this.sample = this.makeSample(this.state, { ...this.sample.input, t: 0 });
  }

  setRates(rates: LinearRates): void {
    this.config = { ...this.config, rates };
  }

  private startState(): DroneState {
    return restingAt(this.config.arena.start, collisionRadiusM(this.config.drone));
  }

  private makeSample(state: DroneState, input: ControlFrame): FlightSample {
    return {
      t: this.time,
      input,
      rateTarget: scale(rateTarget(input, this.config.rates), 1 / DEG),
      state,
      thrust: input.arm ? thrustN(this.config.drone, input.throttle) : 0,
      phase: 'free',
    };
  }
}

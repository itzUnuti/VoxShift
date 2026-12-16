import { clamp } from './math';

export interface VadState {
  /** Voiced phonation, confirmed over several frames. */
  voiced: boolean;
  /** Any speech activity, including unvoiced consonants next to voicing. */
  speech: boolean;
  /** Tracked background level, dBFS. */
  floor: number;
}

/**
 * Voice activity detection from level above an adaptive noise floor plus YIN periodicity.
 * The floor only rises on aperiodic frames, so a long sustained vowel is not mistaken for noise.
 */
export class VoiceActivityDetector {
  private floor = -60;
  private run = 0;
  private hang = 0;
  private started = false;

  constructor(
    private readonly hopSeconds: number,
    private readonly marginDb = 9,
    private readonly maxAperiodicity = 0.28,
    private readonly absoluteFloor = -62,
  ) {}

  update(level: number, aperiodicity: number, f0: number): VadState {
    const periodic = Number.isFinite(f0) && aperiodicity < this.maxAperiodicity;
    if (!this.started) {
      this.started = true;
      this.floor = clamp(level, -90, -45);
    }
    if (level < this.floor) this.floor += (level - this.floor) * Math.min(1, this.hopSeconds / 0.08);
    else if (!periodic) this.floor += Math.min(level - this.floor, 12) * Math.min(1, this.hopSeconds / 1.5);
    this.floor = clamp(this.floor, -100, -25);

    const loud = level > this.floor + this.marginDb && level > this.absoluteFloor;
    this.run = periodic && loud ? this.run + 1 : 0;
    const voiced = this.run >= Math.ceil(0.03 / this.hopSeconds);
    if (voiced) this.hang = Math.round(0.2 / this.hopSeconds);
    else if (this.hang > 0) this.hang--;
    return { voiced, speech: voiced || (this.hang > 0 && loud), floor: this.floor };
  }
}

/**
 * Quality of the pitch that follows the machine (sez. 16.5): it goes down one step at a time when frames are
 * lost for a while, and comes back when things are quiet. Pure: it only sees the time between two frames.
 */
import type { QualityConfig } from '@/data/schemas/presentation';
import type { Quality } from './pitchCanvas';

export type QualityMode = 'auto' | keyof QualityConfig['manual'];

/** Longer gaps are pauses (hidden tab, a menu), not lost frames. */
const PAUSE = 1000;
const WINDOW = 1000;
const LAST: Quality = 3;
/** Frames this close to the typical one are regular. */
const EVEN = 0.2;
/** Frames enough to know how fast the screen is. */
export const CALIBRATION = 8;

let kept: { matchId: string; mode: QualityMode; governor: QualityGovernor } | null = null;

/** One for each match: what was learnt stays, also when the screen is left and opened again. */
export function governorOf(matchId: string, cfg: QualityConfig, mode: QualityMode): QualityGovernor {
  if (kept?.matchId !== matchId || kept.mode !== mode) kept = { matchId, mode, governor: new QualityGovernor(cfg, mode) };
  kept.governor.pause();
  return kept.governor;
}

export class QualityGovernor {
  level: Quality;
  /** Usual milliseconds between two frames of this screen: the shortest typical gap seen. */
  private usual = Infinity;
  private readonly gaps: number[] = [];
  /** Second being measured: its length, frames expected and lost. */
  private time = 0;
  private expected = 0;
  private lost = 0;
  private bad = 0;
  private clean = 0;
  /** Seconds at the lowest quality with every frame just as long: it is the screen that is slower. */
  private even = 0;
  private sinceChange = Infinity;
  /** Seconds since the last step up, and the best level still allowed. */
  private sinceUp = Infinity;
  private best: Quality = 0;

  constructor(
    private readonly cfg: QualityConfig,
    private readonly mode: QualityMode,
  ) {
    this.level = mode === 'auto' ? 0 : (cfg.manual[mode] as Quality);
  }

  /** Time between two frames with nothing to draw: how fast the screen is. */
  calibrate(gap: number): void {
    if (gap <= 2 || gap >= PAUSE / 4) return;
    this.gaps.push(gap);
    if (this.gaps.length < CALIBRATION) return;
    this.usual = Math.min(this.usual, this.typical());
    this.gaps.length = 0;
  }

  /** `gap` = milliseconds since the frame before. */
  frame(gap: number): void {
    if (this.mode !== 'auto' || gap <= 0) return;
    if (gap >= PAUSE) return this.pause();
    this.gaps.push(gap);
    this.time += gap;
    const usual = this.usual === Infinity ? this.typical() : this.usual;
    const frames = gap > usual * this.cfg.lostRatio ? Math.max(2, Math.round(gap / usual)) : 1;
    this.expected += frames;
    this.lost += frames - 1;
    if (this.time >= WINDOW) this.second();
  }

  private typical(): number {
    const sorted = this.gaps.slice().sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] ?? 1000 / 60;
  }

  /** What was being measured does not count any more. */
  pause(): void {
    this.gaps.length = 0;
    this.time = this.expected = this.lost = this.bad = this.clean = this.even = 0;
  }

  private second(): void {
    const { cfg } = this;
    const typical = this.typical();
    this.usual = Math.min(this.usual, typical);
    const seconds = this.time / 1000;
    const share = this.lost / this.expected;
    // Another screen, or a battery saver: with nothing left to take away, regular frames are the new usual.
    const regular = this.gaps.filter((g) => Math.abs(g - typical) < typical * EVEN).length >= this.gaps.length * 0.9;
    this.even = this.level === LAST && share > cfg.lostShare && regular ? this.even + seconds : 0;
    if (this.even >= cfg.badSeconds) {
      this.usual = typical;
      return this.pause();
    }
    this.gaps.length = 0;
    this.time = this.expected = this.lost = 0;
    this.sinceChange += seconds;
    this.sinceUp += seconds;
    this.bad = share > cfg.lostShare ? this.bad + seconds : 0;
    this.clean = share > cfg.lostShare ? 0 : this.clean + seconds;
    if (this.bad >= cfg.badSeconds && this.sinceChange >= cfg.gapSeconds && this.level < LAST) {
      // The step just taken back was too much for this machine: it stays closed until the end.
      if (this.sinceUp <= cfg.relapseSeconds) this.best = (this.level + 1) as Quality;
      this.sinceUp = Infinity;
      this.step(1);
    } else if (this.clean >= cfg.cleanSeconds && this.level > this.best) {
      this.step(-1);
      this.sinceUp = 0;
    }
  }

  private step(by: 1 | -1): void {
    this.level = (this.level + by) as Quality;
    this.sinceChange = this.bad = this.clean = 0;
  }
}

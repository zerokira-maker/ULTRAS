import { describe, expect, it } from 'vitest';
import { PRESENTATION } from '@/data/presentation';
import { CALIBRATION, governorOf, QualityGovernor, type QualityMode } from '@/render/quality';

const cfg = PRESENTATION.quality;
const FRAME = 1000 / 60;

/** A screen at 60 Hz (or `usual` ms a frame), already measured. */
function screen(mode: QualityMode = 'auto', usual = FRAME) {
  const governor = new QualityGovernor(cfg, mode);
  for (let i = 0; i < CALIBRATION; i++) governor.calibrate(usual);
  const run = (seconds: number, lostEvery: number) => {
    let time = 0;
    for (let i = 1; time < seconds * 1000 - 1; i++) {
      const gap = lostEvery > 0 && i % lostEvery === 0 ? usual * 2 : usual;
      governor.frame(gap);
      time += gap;
    }
    return governor.level;
  };
  return { governor, run };
}

describe('quality of the pitch', () => {
  it('stays high on a machine that keeps up, whatever the refresh of the screen', () => {
    expect(screen().run(60, 0)).toBe(0);
    expect(screen().run(60, 40)).toBe(0);
    expect(screen('auto', 1000 / 144).run(60, 0)).toBe(0);
    expect(screen('auto', 1000 / 30).run(60, 0)).toBe(0);
  });

  it('goes down one step at a time, not before a few seconds of lost frames', () => {
    const { run } = screen();
    expect(run(cfg.badSeconds - 1, 4)).toBe(0);
    expect(run(2.5, 4)).toBe(1);
    // The next one waits: the step just taken needs time to be judged.
    expect(run(cfg.gapSeconds - 1.5, 4)).toBe(1);
    expect(run(2.5, 4)).toBe(2);
    expect(run(60, 4)).toBe(3);
  });

  it('a machine slow from the start is seen too', () => {
    // Every frame takes twice what the screen could do.
    const { governor } = screen();
    for (let i = 0; i < 30 * 5; i++) governor.frame(FRAME * 2);
    expect(governor.level).toBeGreaterThan(0);
  });

  it('a single hiccup, a pause or a hidden tab change nothing', () => {
    const { governor, run } = screen();
    run(5, 0);
    governor.frame(300);
    run(5, 0);
    governor.frame(60_000);
    expect(run(5, 0)).toBe(0);
  });

  it('comes back after a quiet while; a step that fails again stays closed', () => {
    const { run } = screen();
    expect(run(5, 4)).toBe(1);
    expect(run(cfg.cleanSeconds - 2, 0)).toBe(1);
    expect(run(4, 0)).toBe(0);
    // Back up, and in trouble again at once: that step is too much for this machine.
    expect(run(6, 4)).toBe(1);
    expect(run(cfg.cleanSeconds * 4, 0)).toBe(1);
  });

  it('a relapse closes the step just taken back, not the one below it', () => {
    const { run } = screen();
    run(5, 4);
    expect(run(cfg.cleanSeconds + 2, 0)).toBe(0);
    // Trouble that goes on: down twice in a row.
    expect(run(9, 4)).toBe(2);
    expect(run(cfg.cleanSeconds + 2, 0)).toBe(1);
    expect(run(cfg.cleanSeconds * 4, 0)).toBe(1);
  });

  it('a screen that becomes slower is learnt: quality comes back', () => {
    const { governor } = screen('auto', 1000 / 120);
    const at60 = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) governor.frame(FRAME);
      return governor.level;
    };
    expect(at60(20)).toBe(3);
    expect(at60(cfg.cleanSeconds * 3 + 10)).toBe(0);
  });

  it('one governor for each match and setting', () => {
    const first = governorOf('m1', cfg, 'auto');
    expect(governorOf('m1', cfg, 'auto')).toBe(first);
    expect(governorOf('m1', cfg, 'low')).not.toBe(first);
    expect(governorOf('m2', cfg, 'auto')).not.toBe(first);
  });

  it('a choice made by hand is never changed', () => {
    for (const mode of ['high', 'medium', 'low'] as const) expect(screen(mode).run(30, 2)).toBe(cfg.manual[mode]);
  });
});

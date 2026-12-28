/** Sound check of the settings: every sound of a match one after the other, over a crowd. Pure. */
import type { AudioConfig, SoundName } from '@/data/schemas/presentation';
import { silence, type Hearing } from './score';

/** What is on after that many seconds; null = the check is over. */
export function checkStep(cfg: AudioConfig, seconds: number): SoundName | null {
  let left = seconds;
  for (const { what, seconds: length } of cfg.check.steps) {
    if (left < length) return what;
    left -= length;
  }
  return null;
}

/** @param starts the step has just begun: single sounds are heard once */
export function checkHearing(cfg: AudioConfig, bpm: number, what: SoundName, starts: boolean): Hearing {
  const [ours, theirs] = [silence(), silence()];
  [ours.crowd, theirs.crowd] = cfg.check.crowd;
  if (what === 'roar') ours.roar = 1;
  if (what === 'whistles') ours.whistles = 1;
  if (what === 'drum') Object.assign(ours, { crowd: 1, bpm });
  const sounds: Hearing['sounds'] = [];
  if (starts && what === 'referee') sounds.push({ what, why: 'fullTime', blows: cfg.referee.blows.fullTime });
  if (starts && what === 'gasp') sounds.push({ what, from: 'ours', strength: 1 }, { what, from: 'theirs', strength: theirs.crowd });
  return { ours, theirs, sounds };
}

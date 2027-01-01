/**
 * What is heard of a match (sez. 16.5): chosen from the same signals as the picture, at the same moment.
 * Pure: mixer.ts plays it.
 *
 * It keeps the two sectors by itself (stands.ts), so that it goes on at the same pace whatever is on the
 * screen: the moving pitch, still pictures or the chronicle alone. A sector is heard for what it is doing,
 * which is also what is drawn: an empty one is silent. Crowds are levels that go up and down, never sounds
 * piling up; only the referee, the gasps and the drums are single sounds.
 */
import type { AudioConfig, StandsConfig } from '@/data/schemas/presentation';
import type { MatchStageView } from '@/sim/football/stageView';
import type { Side } from '@/sim/football/liveTypes';
import { TICK, type Cue, type Danger, type WhistleReason } from '../director';
import { other } from '../pitch';
import { Stands, type Sector } from '../stands';

/** Ours is heard on the left and theirs on the right, as on the screen. */
export type Curva = 'ours' | 'theirs';
export const CURVE = ['ours', 'theirs'] as const satisfies readonly Curva[];

export type Sound =
  /** One blow for each number: the seconds it lasts. */
  | { what: 'referee'; why: WhistleReason; blows: readonly number[] }
  | { what: 'gasp'; from: Curva; strength: number };

/** How loud a sector is now (0-1 of each sound), and the beat of its drums. */
export interface Levels {
  crowd: number;
  roar: number;
  whistles: number;
  /** Beats per minute, 0 = no drums; `phase` = how far it is into the beat (0-1). */
  bpm: number;
  phase: number;
}

/** What the mixer is asked to play: levels as they are now, and the sounds that start now. */
export interface Hearing {
  readonly ours: Levels;
  readonly theirs: Levels;
  /** Emptied by who plays them. */
  readonly sounds: Sound[];
}

export const silence = (): Levels => ({ crowd: 0, roar: 0, whistles: 0, bpm: 0, phase: 0 });

/** After these the chance is over, also when the picture stays on it. */
const OUTCOMES: readonly Cue['kind'][] = ['goal', 'save', 'miss', 'block', 'woodwork'];

export class Score implements Hearing {
  readonly ours = silence();
  readonly theirs = silence();
  readonly sounds: Sound[] = [];
  readonly stands: Stands;
  private settled = false;
  /** A shot that did not go in, seen from behind: how loud the roar of who was shooting started, and the seconds left. */
  private readonly near = { side: 'home' as Side, strength: 0, left: 0 };

  constructor(
    private readonly cfg: AudioConfig,
    stands: StandsConfig,
    private readonly view: MatchStageView,
    followed: Side,
  ) {
    this.stands = new Stands(stands, view, followed);
    this.hear(0, 'home');
  }

  /** The match is opened again half way: the sectors go on with what they were doing. */
  follow(stands: Stands): void {
    for (const c of CURVE) Object.assign(this.stands[c], stands[c]);
    this.sounds.length = 0;
  }

  /** @param close it is seen in the shot view */
  take(cue: Cue, spot: boolean, close = false): void {
    this.stands.take(cue, spot);
    if (close && (cue.kind === 'save' || cue.kind === 'woodwork')) {
      const { near } = this.cfg.crowd;
      // `save` names the side that defends.
      const side = cue.kind === 'save' ? other(cue.side) : cue.side;
      Object.assign(this.near, { side, strength: near[cue.kind === 'save' ? 'save' : cue.part], left: near.seconds });
    }
    if (OUTCOMES.includes(cue.kind)) this.settled = true;
    switch (cue.kind) {
      case 'whistle':
        this.sounds.push({ what: 'referee', why: cue.why, blows: this.cfg.referee.blows[cue.why] });
        break;
      case 'woodwork':
        for (const c of CURVE) {
          const s = this.stands[c];
          if (s.mood === 'gasp' && s.spent === 0) this.sounds.push({ what: 'gasp', from: c, strength: this.presence(s) });
        }
        break;
      case 'strike':
        this.settled = false;
        break;
      case 'reveal':
        if (!cue.line.shot) this.settled = false;
        break;
      default:
    }
  }

  /** One step of the match, after its cues. @param danger how close `attacking` is to a goal */
  tick(danger: Danger, attacking: Side): void {
    this.stands.tick();
    this.near.left = Math.max(0, this.near.left - TICK);
    if (danger === 0) this.settled = false;
    this.hear(this.settled ? 0 : danger, attacking);
  }

  private hear(danger: Danger, attacking: Side): void {
    const { crowd, drum } = this.cfg;
    const { near } = this;
    for (const c of CURVE) {
      const s = this.stands[c];
      const out = this[c];
      const here = this.presence(s);
      const [low, high] = crowd.level;
      out.crowd = here * (low + ((high - low) * s.level) / 100) * crowd.moods[s.mood];
      const [first, last] = crowd.joy;
      const joy = s.mood === 'joy' ? first + ((last - first) * s.spent) / Math.max(0.1, s.spent + s.left) : 0;
      out.roar = here * Math.max(joy, s.side === attacking ? crowd.danger[danger] : 0, s.side === near.side ? (near.strength * near.left) / crowd.near.seconds : 0);
      out.whistles = s.mood === 'whistle' || (s.mood === 'protest' && s.loud) ? here : 0;
      out.bpm = s.bpm || (s.mood === 'choreography' && !s.failed ? drum.choreographyBpm : 0);
      out.phase = s.beat % 1;
    }
  }

  /** How loud the people of a sector can be (0-1): nobody, nothing. */
  private presence(s: Sector): number {
    const { presence, tribunes } = this.cfg.crowd;
    if (s.filled === 0) return s.side === 'home' ? tribunes : 0;
    return presence.floor + (1 - presence.floor) * Math.pow(this.view[s.side].attendance.fill, presence.exponent);
  }
}

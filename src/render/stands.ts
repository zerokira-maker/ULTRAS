/**
 * The two sectors beside the pitch (sez. 16.5): ours and theirs. Each has people (from the real attendance),
 * a mood that comes from the match and from the chronicle, and a beat when it sings. Pure: standsCanvas.ts
 * draws it. The beat is that of the chant in real playback time, whatever the pitch is doing.
 */
import type { Mood, StandsConfig } from '@/data/schemas/presentation';
import type { ChronicleLine } from '@/sim/football/chronicle';
import type { MatchStageView } from '@/sim/football/stageView';
import type { Side } from '@/sim/football/liveTypes';
import { TICK, type Cue } from './director';
import { other } from './pitch';

type Drawing = StandsConfig['choreographies'][keyof StandsConfig['choreographies']];

export interface Sector {
  side: Side;
  /** Share of the places taken (0-1), 0 = nobody. */
  filled: number;
  /** Barometer of the side (0-100): how many move, and how much. */
  level: number;
  mood: Mood;
  /** Seconds of the mood left, and spent. */
  left: number;
  spent: number;
  /** Beats per minute while it sings or claps, 0 = no beat. */
  bpm: number;
  /** Beats so far, with the fraction. */
  beat: number;
  /** What the choreography looks like, and whether it worked. */
  drawing: Drawing | null;
  failed: boolean;
  /** It protests out loud: at other times it is only restless. */
  loud: boolean;
}

/** Stronger moods are not cut short by weaker ones. */
const STRENGTH: Record<Mood, number> = {
  usual: 0, chant: 1, clap: 1, whistle: 1, flags: 2, silence: 2, banner: 2, gasp: 2, protest: 2, pyro: 3, choreography: 3, grief: 4, joy: 5,
};

export class Stands {
  /** Always ours on the left and theirs on the right, whichever way the sides attack. */
  readonly ours: Sector;
  readonly theirs: Sector;
  private readonly both: readonly Sector[];

  constructor(
    private readonly cfg: StandsConfig,
    private readonly view: MatchStageView,
    private readonly followed: Side,
  ) {
    const sector = (side: Side): Sector => {
      const { people, fill } = view[side].attendance;
      const { floor, exponent } = cfg.filled;
      return {
        side, level: 50, mood: 'usual', left: 0, spent: 0, bpm: 0, beat: 0, drawing: null, failed: false, loud: false,
        filled: people > 0 ? Math.min(1, floor + (1 - floor) * Math.pow(fill, exponent)) : 0,
      };
    };
    this.ours = sector(followed);
    this.theirs = sector(other(followed));
    this.both = [this.ours, this.theirs];
  }

  of(side: Side): Sector {
    return side === this.followed ? this.ours : this.theirs;
  }

  setLevels(home: number, away: number): void {
    this.of('home').level = home;
    this.of('away').level = away;
  }

  private set(s: Sector, mood: Mood, seconds: number, bpm = 0): boolean {
    if (s.filled === 0 || (s.left > 0 && STRENGTH[mood] < STRENGTH[s.mood])) return false;
    s.mood = mood;
    s.left = seconds;
    s.spent = 0;
    s.bpm = bpm;
    s.drawing = null;
    s.failed = s.loud = false;
    return true;
  }

  /** @param spot the shot is a penalty: when it does not go in, who defends rejoices */
  take(cue: Cue, spot = false): void {
    const r = this.cfg.reaction;
    switch (cue.kind) {
      case 'cut':
        for (const s of this.both) this.set(s, 'usual', 0);
        break;
      case 'goal':
        this.set(this.of(cue.side), 'joy', r.joy);
        this.set(this.of(other(cue.side)), 'grief', r.grief);
        break;
      case 'miss':
      case 'save':
      case 'woodwork': {
        // `save` names the side that defends.
        const shooting = cue.kind === 'save' ? other(cue.side) : cue.side;
        this.set(this.of(shooting), 'gasp', r.gasp);
        if (spot) this.set(this.of(other(shooting)), 'joy', r.relief);
        // In play the frame takes everybody's breath away.
        else if (cue.kind === 'woodwork') this.set(this.of(other(shooting)), 'gasp', r.gasp);
        break;
      }
      case 'penalty':
        // The home crowd whistles what goes against it.
        if (cue.side === 'away') this.set(this.of('home'), 'whistle', r.whistle);
        break;
      case 'card':
        if (cue.side === 'home' && cue.color !== 'yellow') this.set(this.of('home'), 'whistle', r.whistle);
        break;
      case 'reveal':
        this.read(cue.line);
        break;
      default:
    }
  }

  /** What the text says of the stands, the stands do. */
  private read(line: ChronicleLine): void {
    const { cfg, ours, theirs, view } = this;
    const r = cfg.reaction;
    if (cfg.whistled.includes(`${line.family}.v${line.variant}`)) return void this.set(ours, 'whistle', r.whistle);
    if (line.kind === 'colour') {
      if (line.family.endsWith('ownChant') || line.family.endsWith('outside')) this.set(ours, 'chant', r.chant, cfg.bpm.support);
      else if (line.family.endsWith('rivalChant')) this.set(theirs, 'chant', r.chant, cfg.bpm.support);
      else if (line.family.endsWith('whistles')) this.set(ours, 'whistle', r.whistle);
      else if (line.family.endsWith('silence')) this.set(ours, 'silence', r.silence / 2);
      else if (line.family.endsWith('tension')) this.set(ours, 'protest', r.protest / 2);
      return;
    }
    if (line.eventKind === 'curvaIncident') {
      if (line.family.endsWith('rivalChant')) this.set(theirs, 'chant', r.chant, cfg.bpm.against);
      else if (line.family.endsWith('tension')) {
        this.set(ours, 'protest', r.protest / 2);
        this.set(theirs, 'protest', r.protest / 2);
      } else if (line.family.endsWith('malaise') || line.family.endsWith('steward')) this.set(ours, 'silence', r.silence / 2);
      return;
    }
    if (line.eventKind !== 'curvaAction') return;
    // Family: curvaAction.<action>.<ok|failed>
    const [, action, outcome] = line.family.split('.');
    const ok = outcome !== 'failed';
    switch (action) {
      case 'chant': {
        const chant = line.chantId ? view.chants[line.chantId] : undefined;
        this.set(ours, 'chant', r.chant, cfg.bpm[chant?.type ?? 'support']);
        break;
      }
      case 'answer':
        this.set(ours, 'chant', r.chant, cfg.bpm.against);
        break;
      case 'clap':
      case 'lead':
      case 'drum':
        this.set(ours, 'clap', r.clap, cfg.clapBpm);
        break;
      case 'flags':
      case 'wave':
        this.set(ours, 'flags', r.flags);
        break;
      case 'silence':
        this.set(ours, 'silence', r.silence);
        break;
      case 'protest':
        if (this.set(ours, 'protest', r.protest)) ours.loud = true;
        break;
      case 'pyro':
        if (ok) this.set(ours, 'pyro', r.pyro);
        break;
      case 'banner':
        if (ok) this.set(ours, 'banner', r.banner);
        break;
      case 'choreography':
        if (this.set(ours, 'choreography', r.choreography)) {
          ours.drawing = view.choreography ? cfg.choreographies[view.choreography] : 'cards';
          ours.failed = !ok;
        }
        break;
      default:
    }
  }

  tick(): void {
    for (const s of this.both) {
      if (s.bpm > 0) s.beat += (s.bpm / 60) * TICK;
      if (s.left <= 0) continue;
      s.left -= TICK;
      s.spent += TICK;
      if (s.left <= 0) {
        s.mood = 'usual';
        s.bpm = 0;
        s.drawing = null;
        s.failed = false;
      }
    }
  }
}

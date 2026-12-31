/**
 * The whole picture of a match: pitch, camera, effects and stands advancing together, one tick at a time.
 * Pure (no DOM): the match screen decides how many ticks run and draws the result.
 */
import type { Presentation } from '@/data/schemas/presentation';
import type { ChronicleLine } from '@/sim/football/chronicle';
import type { MatchChronicleView } from '@/sim/football/chronicleView';
import type { MatchStageView } from '@/sim/football/stageView';
import type { Side } from '@/sim/football/liveTypes';
import { Camera } from './camera';
import { Stage, TICK, type Cue } from './director';
import { Effects } from './effects';
import { attackingRight } from './pitch';
import { ShotScene, type ShotMode } from './shotScene';
import { Stands } from './stands';

export interface ShowOptions {
  /** Still pictures: the whole pitch, no shake, no flash, no particles. */
  still: boolean;
  /** Share of flash, shake and particles (0-1). */
  effects: number;
}

export class Show {
  readonly stage: Stage;
  readonly camera: Camera;
  readonly effects: Effects;
  readonly stands: Stands;
  /** The shots of the followed side seen from behind; while one is on, the match stands still. */
  readonly shot: ShotScene;
  shots: ShotMode = 'never';
  private rest = 0;
  /** @param spot the shot is a penalty, in the match or in the shoot-out */
  onCue: ((cue: Cue, spot: boolean) => void) | null = null;

  constructor(
    view: MatchStageView,
    readonly followed: Side,
    presentation: Presentation,
    pacing: MatchChronicleView['pacing'],
    options: ShowOptions,
  ) {
    this.stage = new Stage(view, followed, presentation, pacing);
    this.camera = new Camera(presentation.stage.camera, options.still, 0);
    this.effects = new Effects(presentation.stage.effects, 0);
    this.stands = new Stands(presentation.stands, view, followed);
    this.shot = new ShotScene(presentation.stage);
    this.set(options);
  }

  set(options: ShowOptions): void {
    this.camera.still = options.still;
    this.camera.shake = options.still ? 0 : options.effects;
    this.effects.amount = options.still ? 0 : options.effects;
  }

  get line(): ChronicleLine | null {
    return this.stage.line;
  }
  get t(): number {
    return this.stage.t;
  }
  get duration(): number {
    return this.stage.duration;
  }
  get over(): boolean {
    return this.stage.over;
  }
  /** Side attacking to the right of the screen now. */
  get right(): Side {
    return attackingRight(this.stage.line?.period ?? 'pre', this.followed);
  }
  /** The match waits for a shot to be seen. */
  get frozen(): boolean {
    return this.shot.active;
  }
  begin(line: ChronicleLine, next: ChronicleLine | null): void {
    this.stage.begin(line, next);
  }

  tick(): void {
    const { stage, camera, effects, stands } = this;
    if (this.shot.due(stage, this.followed, this.shots)) {
      this.rest = 0;
      return this.shot.open(stage);
    }
    stage.tick();
    const { spot } = this;
    for (const cue of stage.cues) {
      camera.take(cue);
      effects.take(cue, stage);
      stands.take(cue, spot);
      this.onCue?.(cue, spot);
    }
    stage.cues.length = 0;
    camera.tick(stage);
    effects.tick(stage);
    stands.tick();
  }

  private get spot(): boolean {
    return this.stage.line?.shot?.penalty === true || this.stage.shootout;
  }

  /** Text, score, sounds and stands learn of a shot when it is seen. */
  private readonly tell = (cue: Cue): void => {
    this.stands.take(cue, this.spot);
    this.onCue?.(cue, this.spot);
  };

  /** Goes on with the shot being shown. @param ticked told after every step */
  playShot(seconds: number, ticked?: () => void): void {
    this.rest += seconds;
    while (this.frozen && this.rest >= TICK) {
      this.rest -= TICK;
      this.shot.tick(this.tell);
      this.stands.tick();
      if (this.shot.over) this.skipShot();
      ticked?.();
    }
  }

  /** Part of a step not played yet (0-1). */
  get shotBlend(): number {
    return Math.min(1, this.rest / TICK);
  }

  /** The end of the shot, or straight there: back on the pitch, at the outcome, with everything told. */
  skipShot(): void {
    const { shot, camera, effects, stage } = this;
    if (!shot.active) return;
    shot.tellAll(this.tell);
    shot.active = false;
    effects.trail = effects.pass = 0;
    for (const cue of shot.cues) {
      if (cue.kind === 'strike' || cue.kind === 'pass') continue;
      camera.take(cue);
      effects.take(cue, stage);
    }
    camera.snap(stage);
  }

  /** Reduced motion: straight to the moment the text tells, for a still picture. */
  toReveal(): void {
    const { stage } = this;
    while (!stage.over && stage.t <= stage.revealAt) this.tick();
  }

  /** Lines already told when the match is opened again: the pitch gets where it would be. */
  resume(lines: readonly ChronicleLine[]): void {
    const { stage } = this;
    let from = 0;
    lines.forEach((l, i) => {
      if (l.eventKind === 'periodStart') from = i;
    });
    // Everybody starts a period from his place: before it, only the ends and who was sent off matter.
    for (const l of lines.slice(0, from)) stage.skip(l);
    for (let i = from; i < lines.length; i++) {
      stage.begin(lines[i] as ChronicleLine, lines[i + 1] ?? null);
      while (!stage.over) this.tick();
    }
  }
}

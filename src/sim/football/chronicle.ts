/**
 * Text chronicle of a followed-club match (sez. 16.2, 26.1). Pure: turns the
 * engine events (liveTypes.ts) into lines { i18n key, params, weight } and never
 * touches the world nor the main RNG.
 *
 * - Perspective: "own" = the followed club, "rival" = the opponent. Params: {minute},
 *   {club}, {opponent}, {team}, {scorer}, {assist}, {footballer}, {score} (own-rival,
 *   e.g. "2-1"), {ownScore}, {rivalScore}, {minutes} (stoppage; on the stoppage line {minute} = added minutes).
 * - Variants: a family key (chronicle.goal.normal.own...) is a variant group in it.json.
 *   The variant is picked deterministically from hash(matchId, seq, family), skipping the
 *   last N picks of that family in the same match (balance chronicle.variantMemory).
 * - Colour lines ("vita della curva") are inserted after filler events from the same hash.
 *   Same seed + same events = same lines, whatever the pace of the playback.
 * - Some goals bring a second line that tells the story so far (`chronicle.story.*`: a brace, a goal against the run
 *   of play, a derby): it is read from the events before it, and never speaks of our curva.
 * - A family missing from the text catalog degrades to FALLBACK_KEY (never throws).
 */
import type { Position } from '@/data/schemas/footballBalance';
import type { TextParams } from '@/core/world';
import type { ChronicleBalance } from '@/data/schemas/chronicleBalance';
import type { ClosureChoice } from '@/sim/club/types';
import type { TextCatalog } from '@/data/textCatalog';
import type { EventWeight, LiveEvent, LivePeriod, ShotOutcome, Side } from './liveTypes';

export const CHRONICLE_NS = 'chronicle';
export const FALLBACK_KEY = 'liveMatch.fallbackLine';
export const ANONYMOUS_KEY = `${CHRONICLE_NS}.anonymousFootballer`;

export const COLOUR_FAMILIES = [
  'ownChant',
  'rivalChant',
  'whistles',
  'silence',
  'steward',
  'tension',
  'cold',
  'rain',
  'heat',
  'wind',
  /** Voices from outside the closed sector. */
  'outside',
] as const;
export type ColourFamily = (typeof COLOUR_FAMILIES)[number];

/** What the opening line says of the weather, `chronicle.weather.<name>`. */
export const OPENINGS = ['heavyRain', 'rain', 'heat', 'cold', 'wind', 'cloudy', 'clear'] as const;

export type Perspective = 'own' | 'rival';

/** Which part of the goal frame a shot hits: chosen first, then the phrase of that part. */
export const WOODWORK_PARTS = ['post', 'bar', 'angle'] as const;
export type WoodworkPart = (typeof WOODWORK_PARTS)[number];

/** Tabellino entry carried by goal and card lines (names already resolved, null = unnamed). */
export type TabEntry =
  | { type: 'goal'; side: Side; name: string | null; penalty: boolean; ownGoal: boolean }
  | { type: 'card'; side: Side; name: string | null; color: 'yellow' | 'secondYellow' | 'red' }
  /** `name` goes off, `on` comes on (null = unnamed, who plays as `role`). */
  | { type: 'sub'; side: Side; name: string | null; on: string | null; role: Position; injury: boolean }
  | { type: 'injury'; side: Side; name: string | null };

export interface ChronicleLine {
  /** `${seq}.${sub}`: sub 0 = the event line, 1 = colour line after it. */
  id: string;
  seq: number;
  sub: number;
  /** Full i18n key (variant included) or FALLBACK_KEY. */
  key: string;
  params: TextParams;
  weight: EventWeight;
  kind: 'event' | 'colour';
  eventKind: LiveEvent['kind'] | null;
  period: LivePeriod;
  minute: number;
  added: number;
  /** Scoreboard [home, away] after the line. */
  score: [number, number];
  tab?: TabEntry;
  /** Family of `key` without `chronicle.` and number of the variant (0 = plain key): how the pitch stages the phrase. */
  family: string;
  variant: number;
  /** What the 2D pitch needs to stage the event (event lines only). */
  side?: Side;
  shot?: { outcome: ShotOutcome | 'goal'; penalty: boolean; part?: WoodworkPart };
  /** Who the event is about (scorer, taker, who committed the foul...); null = an unnamed footballer. */
  footballerId?: string | null;
  /** Curva actions: the chant that starts. */
  chantId?: string;
  /** Substitutions: who comes on (null = unnamed). */
  inId?: string | null;
}

export interface ChronicleContext {
  matchId: string;
  followedSide: Side;
  followedClubId: string;
  /** Names of the followed club and of the opponent. */
  club: string;
  opponent: string;
  /** Our sector is closed, and where the curva is (sim/club/sector.ts). */
  curvaOut?: ClosureChoice;
  /** The two clubs share the city (matchNews.ts, isDerby). */
  derby?: boolean;
  /** The away fans were kept out: theirs at home, ours when we play away (sim/politics/measures.ts). */
  guestsOut?: boolean;
  /** The weather of the match (sim/weather): opening line and colour lines. */
  weather: ChronicleWeather;
  /** Key footballers by id (names). */
  footballers: Record<string, { name: string }>;
  text: Pick<TextCatalog, 'variants' | 'known'>;
  cfg: ChronicleBalance;
}

export interface ChronicleWeather {
  opening: (typeof OPENINGS)[number];
  rain: boolean;
  cold: boolean;
  heat: boolean;
  wind: boolean;
}

/** Recent variant picks per family, within one match. */
export type ChronicleMemory = Record<string, number[]>;

/* ------------------------------------------------------------------ hashing */

/** 32-bit FNV-1a with a final avalanche; pure and platform independent. */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Uniform in [0, 1) from a string. */
export function unit(text: string): number {
  return hash32(text) / 4294967296;
}

/* ------------------------------------------------------------- key picking */

/** Variants that tell of people who are not in the stadium: ours or theirs (balance chronicle.absent). */
function absentVariants(ctx: Pick<ChronicleContext, 'cfg'> & Partial<Pick<ChronicleContext, 'followedSide' | 'guestsOut'>>): readonly string[] | null {
  if (!ctx.guestsOut) return null;
  return ctx.followedSide === 'away' ? ctx.cfg.absent.ours : ctx.cfg.absent.theirs;
}

/**
 * Picks the variant of `family`, avoiding the family's recent picks. Plain (non variant)
 * keys are returned as is; unknown keys give FALLBACK_KEY.
 */
export function pickVariantKey(
  ctx: Pick<ChronicleContext, 'matchId' | 'text' | 'cfg'> & Partial<Pick<ChronicleContext, 'followedSide' | 'guestsOut'>>,
  family: string,
  seq: number,
  memory: ChronicleMemory,
): string {
  const count = ctx.text.variants[family] ?? 0;
  if (count === 0) return ctx.text.known[family] === 1 ? family : FALLBACK_KEY;
  if (count === 1) return `${family}.v1`;
  const absent = absentVariants(ctx);
  const usable: number[] = [];
  for (let i = 1; i <= count; i++) if (!absent?.includes(`${family.slice(CHRONICLE_NS.length + 1)}.v${i}`)) usable.push(i);
  const size = Math.min(ctx.cfg.variantMemory, usable.length - 1);
  const recent = memory[family] ?? [];
  const blocked = new Set(recent.slice(-size));
  const options = size > 0 ? usable.filter((i) => !blocked.has(i)) : usable;
  const picked = options[Math.floor(unit(`${ctx.matchId}:${seq}:${family}`) * options.length)] as number;
  if (size > 0) memory[family] = [...recent, picked].slice(-size);
  return `${family}.v${picked}`;
}

const CLOSED_NS = `${CHRONICLE_NS}.closed`;
const OUTSIDE: ColourFamily = 'outside';
const OUTSIDE_FAMILY = `curva.${OUTSIDE}`;

/** The family that tells the same thing without our curva in the stand, when there is one. */
function familyFor(ctx: ChronicleContext, family: string): string {
  if (!ctx.curvaOut) return family;
  const name = family.slice(CHRONICLE_NS.length + 1);
  return name === OUTSIDE_FAMILY || ctx.cfg.closedFamilies.includes(name) ? `${CLOSED_NS}.${name}` : family;
}

/** Families of the matches with our sector closed (tests check them against the catalog). */
export const closedFamilyKeys = (cfg: Pick<ChronicleBalance, 'closedFamilies'>): string[] =>
  [...cfg.closedFamilies, OUTSIDE_FAMILY].map((name) => `${CLOSED_NS}.${name}`);

/** `chronicle.shot.off.own.v3` -> family `shot.off.own`, variant 3. */
function phraseOf(key: string): Pick<ChronicleLine, 'family' | 'variant'> {
  const m = /^chronicle\.(.+?)(?:\.v(\d+))?$/.exec(key);
  return { family: m?.[1] ?? '', variant: Number(m?.[2] ?? 0) };
}

/** The part of the frame hit by a woodwork: always the same for the same event of the same match. */
export function woodworkPart(ctx: Pick<ChronicleContext, 'matchId' | 'cfg'>, seq: number, penalty: boolean): WoodworkPart {
  const shares: Partial<Record<WoodworkPart, number>> = penalty ? ctx.cfg.woodwork.penalty : ctx.cfg.woodwork.open;
  const total = WOODWORK_PARTS.reduce((n, p) => n + (shares[p] ?? 0), 0);
  let u = unit(`${ctx.matchId}:${seq}:woodwork`) * total;
  for (const p of WOODWORK_PARTS) {
    if (u < (shares[p] ?? 0)) return p;
    u -= shares[p] ?? 0;
  }
  return 'post';
}

/* ------------------------------------------------------------------- params */

const who = (ctx: ChronicleContext, id: string | null | undefined): string =>
  id ? (ctx.footballers[id]?.name ?? `$t(${ANONYMOUS_KEY})`) : `$t(${ANONYMOUS_KEY})`;

export function minuteLabel(e: Pick<LiveEvent, 'minute' | 'added'>): string {
  return e.added > 0 ? `${e.minute}+${e.added}` : `${e.minute}`;
}

const perspective = (ctx: ChronicleContext, side: Side): Perspective =>
  side === ctx.followedSide ? 'own' : 'rival';

function scoreParams(ctx: ChronicleContext, score: [number, number]): TextParams {
  const own = ctx.followedSide === 'home' ? score[0] : score[1];
  const rival = ctx.followedSide === 'home' ? score[1] : score[0];
  return { score: `${own}-${rival}`, ownScore: own, rivalScore: rival };
}

function baseParams(ctx: ChronicleContext, e: LiveEvent, team: Side | null): TextParams {
  return {
    minute: minuteLabel(e),
    club: ctx.club,
    opponent: ctx.opponent,
    team: team === null || team === ctx.followedSide ? ctx.club : ctx.opponent,
    // Defaults for events without a named footballer; specific events override them.
    footballer: `$t(${ANONYMOUS_KEY})`,
    scorer: `$t(${ANONYMOUS_KEY})`,
    assist: `$t(${ANONYMOUS_KEY})`,
    ...scoreParams(ctx, e.score),
  };
}

/* --------------------------------------------------------- family selection */

interface Pick1 {
  family: string;
  params: TextParams;
  tab?: TabEntry;
}

const SHOT_PENALTY_OUTCOME = { off: 'off', blocked: 'saved', saved: 'saved', woodwork: 'woodwork' } as const;

/** What has happened before an event, from the lines already told. */
export interface Story {
  /** Goals of each footballer. */
  goals: Record<string, number>;
  /** Most goals each perspective has been behind. */
  deficit: Record<Perspective, number>;
}
const newStory = (): Story => ({ goals: {}, deficit: { own: 0, rival: 0 } });

/** The second line of a goal, or null: one story at a time, the rarest first. */
function storyOf(ctx: ChronicleContext, e: Extract<LiveEvent, { kind: 'goal' }>, story: Story): string | null {
  const p = perspective(ctx, e.side);
  const mine = e.scorerId && !e.ownGoal ? (story.goals[e.scorerId] ?? 0) : 0;
  const what = mine === 3 ? 'hatTrick' : mine === 2 ? 'brace' : e.against ? 'against' : ctx.derby ? 'derby' : null;
  return what && `${CHRONICLE_NS}.story.${what}.${p}`;
}

/** Previous scoreboard (before the event), needed for equalizer / lead goals. */
function scoreBefore(e: LiveEvent): [number, number] {
  if (e.kind !== 'goal') return e.score;
  return e.side === 'home' ? [e.score[0] - 1, e.score[1]] : [e.score[0], e.score[1] - 1];
}

/**
 * Template family and params of one event (null = the event has no line, e.g. the end
 * of the shoot-out, covered by the full-time line). Pure: needs only the event and context.
 */
export function describeEvent(ctx: ChronicleContext, e: LiveEvent, story: Story = newStory()): Pick1 | null {
  const NS = CHRONICLE_NS;
  switch (e.kind) {
    case 'periodStart':
      if (e.phase === 'H1' && ctx.derby) return { family: `${NS}.derby.start`, params: baseParams(ctx, e, null) };
      return { family: `${NS}.period.start.${e.phase}`, params: baseParams(ctx, e, null) };
    case 'periodEnd':
      return e.phase === 'PENS' ? null : { family: `${NS}.period.end.${e.phase}`, params: baseParams(ctx, e, null) };
    case 'stoppage':
      return { family: `${NS}.stoppage`, params: { ...baseParams(ctx, e, null), minute: e.minutes, minutes: e.minutes } };
    case 'possession':
      return { family: `${NS}.possession.${perspective(ctx, e.side)}`, params: baseParams(ctx, e, e.side) };
    case 'attack':
      return {
        family: `${NS}.attack.${perspective(ctx, e.side)}`,
        params: { ...baseParams(ctx, e, e.side), footballer: who(ctx, e.footballerId) },
      };
    case 'keyPass':
      return {
        family: `${NS}.keyPass.${perspective(ctx, e.side)}`,
        params: { ...baseParams(ctx, e, e.side), footballer: who(ctx, e.footballerId) },
      };
    case 'shot': {
      const p = perspective(ctx, e.side);
      const what = e.penalty ? `penalty.${SHOT_PENALTY_OUTCOME[e.outcome]}` : e.outcome;
      const part = e.outcome === 'woodwork' ? `.${woodworkPart(ctx, e.seq, e.penalty)}` : '';
      const family = `${NS}.shot.${what}${part}.${p}`;
      return { family, params: { ...baseParams(ctx, e, e.side), footballer: who(ctx, e.footballerId) } };
    }
    case 'goal': {
      const p = perspective(ctx, e.side);
      const [bh, ba] = scoreBefore(e);
      const [mine, theirs] = e.side === 'home' ? [bh, ba] : [ba, bh];
      let kind: string;
      // Most specific narrative first: own goal, penalty, then the score story, then the clock.
      if (e.ownGoal) kind = 'ownGoal';
      else if (e.penalty) kind = 'penalty';
      else if (mine + 1 === theirs) kind = 'equalizer';
      else if (mine === theirs) kind = mine === 0 ? 'opener' : story.deficit[p] > 0 ? 'comeback' : 'lead';
      else if (mine < theirs) kind = 'reopen';
      else if (e.minute >= ctx.cfg.lateGoalMinute) kind = 'late';
      else if (e.from === 'corner') kind = 'corner';
      else kind = 'normal';
      const family = `${NS}.goal.${kind}.${p}`;
      const scorer = who(ctx, e.scorerId);
      return {
        family,
        params: {
          ...baseParams(ctx, e, e.side),
          scorer,
          assist: who(ctx, e.assistId),
          footballer: scorer,
        },
        tab: {
          type: 'goal',
          side: e.side,
          name: e.scorerId ? (ctx.footballers[e.scorerId]?.name ?? null) : null,
          penalty: e.penalty,
          ownGoal: e.ownGoal,
        },
      };
    }
    case 'corner':
      return {
        family: `${NS}.corner.${perspective(ctx, e.side)}`,
        params: { ...baseParams(ctx, e, e.side), footballer: who(ctx, e.footballerId) },
      };
    case 'recovery':
      return {
        family: `${NS}.recovery.${perspective(ctx, e.side)}`,
        params: { ...baseParams(ctx, e, e.side), footballer: who(ctx, e.footballerId) },
      };
    case 'sub': {
      const out = e.footballerId ? (ctx.footballers[e.footballerId]?.name ?? null) : null;
      const on = e.inId ? (ctx.footballers[e.inId]?.name ?? null) : null;
      return {
        family: `${NS}.sub.${e.why}.${perspective(ctx, e.side)}`,
        params: { ...baseParams(ctx, e, e.side), footballer: who(ctx, e.footballerId), on: on ?? `$t(${NS}.fresh.${e.role})` },
        tab: { type: 'sub', side: e.side, name: out, on, role: e.role, injury: e.why === 'injury' },
      };
    }
    case 'injury':
      return {
        family: `${NS}.injury.${e.short ? 'short' : 'off'}.${perspective(ctx, e.side)}`,
        params: { ...baseParams(ctx, e, e.side), footballer: who(ctx, e.footballerId) },
        tab: { type: 'injury', side: e.side, name: e.footballerId ? (ctx.footballers[e.footballerId]?.name ?? null) : null },
      };
    case 'spell':
      return {
        family: `${NS}.spell.${e.phase === 'end' ? 'end' : e.siege ? 'siege' : 'start'}.${perspective(ctx, e.side)}`,
        params: baseParams(ctx, e, e.side),
      };
    case 'offside':
      return {
        family: `${NS}.offside.${perspective(ctx, e.side)}`,
        params: { ...baseParams(ctx, e, e.side), footballer: who(ctx, e.footballerId) },
      };
    case 'foul':
      return {
        family: `${NS}.foul.${perspective(ctx, e.side)}`,
        params: { ...baseParams(ctx, e, e.side), footballer: who(ctx, e.footballerId) },
      };
    case 'card':
      return {
        family: `${NS}.card.${e.color}.${perspective(ctx, e.side)}`,
        params: { ...baseParams(ctx, e, e.side), footballer: who(ctx, e.footballerId) },
        tab: {
          type: 'card',
          side: e.side,
          name: e.footballerId ? (ctx.footballers[e.footballerId]?.name ?? null) : null,
          color: e.color,
        },
      };
    case 'penaltyAwarded':
      return {
        family: `${NS}.penaltyAwarded.${perspective(ctx, e.side)}`,
        params: { ...baseParams(ctx, e, e.side), footballer: who(ctx, e.footballerId) },
      };
    case 'crowd':
      return {
        family: `${NS}.crowd.${e.delta >= 0 ? 'up' : 'down'}.${perspective(ctx, e.side)}`,
        params: baseParams(ctx, e, e.side),
      };
    case 'curvaAction':
      return {
        family: e.outcome === 'refused' ? `${NS}.curvaAction.refused` : `${NS}.curvaAction.${e.action}.${e.outcome}`,
        params: {
          ...baseParams(ctx, e, e.side),
          chant: e.chantId ? `$t(chant.${e.chantId}.name)` : '',
        },
      };
    case 'curvaIncident':
      return { family: `${NS}.curvaIncident.${e.incident}`, params: baseParams(ctx, e, e.side) };
    case 'shootoutKick': {
      const own = ctx.followedSide === 'home' ? e.pens[0] : e.pens[1];
      const rival = ctx.followedSide === 'home' ? e.pens[1] : e.pens[0];
      return {
        family: `${NS}.shootoutKick.${e.scored ? 'scored' : 'missed'}.${perspective(ctx, e.side)}`,
        params: {
          ...baseParams(ctx, e, e.side),
          footballer: who(ctx, e.footballerId),
          score: `${own}-${rival}`,
          ownScore: own,
          rivalScore: rival,
        },
      };
    }
    case 'fullTime': {
      const own = ctx.followedSide === 'home' ? e.score[0] : e.score[1];
      const rival = ctx.followedSide === 'home' ? e.score[1] : e.score[0];
      // Level on goals: a shoot-out / extra-time winner decides, otherwise it is a draw.
      const outcome =
        own !== rival ? (own > rival ? 'win' : 'loss') : e.winnerId === null ? 'draw' : e.winnerId === ctx.followedClubId ? 'win' : 'loss';
      const turned =
        outcome === 'win' && story.deficit.own > 0 ? 'comeback' : outcome === 'loss' && story.deficit.rival > 0 ? 'collapse' : null;
      if (ctx.derby) return { family: `${NS}.derby.${outcome}`, params: baseParams(ctx, e, null) };
      if (turned && own !== rival) return { family: `${NS}.fullTime.${turned}`, params: baseParams(ctx, e, null) };
      return { family: `${NS}.fullTime.${outcome}`, params: baseParams(ctx, e, null) };
    }
  }
}

/* ------------------------------------------------------------ colour lines */

interface ColourState {
  /** Scoreboard from the followed club's point of view. */
  ownGoals: number;
  rivalGoals: number;
  /** Last barometer seen per perspective (default 50 until a crowd event). */
  ownLevel: number;
  rivalLevel: number;
  lastFamily: ColourFamily | null;
}

function colourWeights(ctx: ChronicleContext, st: ColourState): Record<ColourFamily, number> {
  const c = ctx.cfg.colour;
  const w = c.familyWeights;
  const behind = st.ownGoals < st.rivalGoals;
  const swing = (level: number) => Math.max(c.swingFloor, 1 + (level - c.barometerNeutral) * c.barometerSwing);
  const out: Record<ColourFamily, number> = {
    ownChant: w.ownChant * swing(st.ownLevel),
    rivalChant: w.rivalChant * swing(st.rivalLevel),
    whistles: w.whistles * (behind ? c.losingBoost : 1),
    silence: behind ? w.silence * c.losingBoost : 0,
    steward: w.steward,
    tension: w.tension,
    cold: ctx.weather.cold ? w.cold : 0,
    rain: ctx.weather.rain ? w.rain : 0,
    heat: ctx.weather.heat ? w.heat : 0,
    wind: ctx.weather.wind ? w.wind : 0,
    outside: ctx.curvaOut === 'outside' ? w.outside : 0,
  };
  // Nobody of ours is in the stand.
  if (ctx.curvaOut) out.ownChant = out.silence = out.steward = 0;
  // Nobody has travelled: theirs do not sing, or ours do not do anything.
  if (ctx.guestsOut && ctx.followedSide === 'home') out.rivalChant = 0;
  if (ctx.guestsOut && ctx.followedSide === 'away') out.ownChant = out.silence = out.steward = out.whistles = out.tension = 0;
  // Not twice in a row.
  if (st.lastFamily) out[st.lastFamily] = 0;
  return out;
}

function pickColour(ctx: ChronicleContext, st: ColourState, seq: number): ColourFamily | null {
  const weights = colourWeights(ctx, st);
  const total = COLOUR_FAMILIES.reduce((n, f) => n + weights[f], 0);
  if (total <= 0) return null;
  let u = unit(`${ctx.matchId}:${seq}:colourFamily`) * total;
  for (const f of COLOUR_FAMILIES) {
    if (u < weights[f]) return f;
    u -= weights[f];
  }
  return null;
}

/* ----------------------------------------------------------------- builder */

/**
 * Lines of a whole match (or its first events). Stateless: the memory is rebuilt from the
 * first event, so any prefix gives the same lines as the full match (incremental polling
 * and replays agree).
 */
export function buildChronicle(events: readonly LiveEvent[], ctx: ChronicleContext): ChronicleLine[] {
  const lines: ChronicleLine[] = [];
  const memory: ChronicleMemory = {};
  const story = newStory();
  const st: ColourState = { ownGoals: 0, rivalGoals: 0, ownLevel: 50, rivalLevel: 50, lastFamily: null };
  let sinceColour = ctx.cfg.colour.minGap;
  let colourCount = 0;

  for (const e of events) {
    st.ownGoals = ctx.followedSide === 'home' ? e.score[0] : e.score[1];
    st.rivalGoals = ctx.followedSide === 'home' ? e.score[1] : e.score[0];
    if (e.kind === 'crowd') {
      if (e.side === ctx.followedSide) st.ownLevel = e.level;
      else st.rivalLevel = e.level;
    }
    sinceColour += 1;
    const d = describeEvent(ctx, e, story);
    if (d) {
      const key = pickVariantKey(ctx, familyFor(ctx, d.family), e.seq, memory);
      const line: ChronicleLine = {
        id: `${e.seq}.0`,
        seq: e.seq,
        sub: 0,
        key,
        ...phraseOf(key),
        params: d.params,
        weight: e.weight,
        kind: 'event',
        eventKind: e.kind,
        period: e.period,
        minute: e.minute,
        added: e.added,
        score: [e.score[0], e.score[1]],
      };
      if (d.tab) line.tab = d.tab;
      if (e.side !== null) line.side = e.side;
      const who = e.kind === 'goal' ? e.scorerId : 'footballerId' in e ? e.footballerId : undefined;
      if (who !== undefined) line.footballerId = who;
      if (e.kind === 'sub') line.inId = e.inId;
      if (e.kind === 'curvaAction' && e.chantId) line.chantId = e.chantId;
      if (e.kind === 'shot')
        line.shot = {
          outcome: e.outcome,
          penalty: e.penalty,
          ...(e.outcome === 'woodwork' && { part: woodworkPart(ctx, e.seq, e.penalty) }),
        };
      if (e.kind === 'goal') line.shot = { outcome: 'goal', penalty: e.penalty };
      if (e.kind === 'shootoutKick') line.shot = { outcome: e.scored ? 'goal' : 'saved', penalty: true };
      lines.push(line);
    }
    const c = ctx.cfg.colour;
    const second = (family: string, params: TextParams): void => {
      const key = pickVariantKey(ctx, family, e.seq, memory);
      lines.push({
        id: `${e.seq}.1`,
        seq: e.seq,
        sub: 1,
        key,
        ...phraseOf(key),
        params,
        weight: c.weight as EventWeight,
        kind: 'colour',
        eventKind: null,
        period: e.period,
        minute: e.minute,
        added: e.added,
        score: [e.score[0], e.score[1]],
      });
    };
    const colour = (family: string): void => {
      sinceColour = 0;
      colourCount += 1;
      second(family, baseParams(ctx, e, null));
    };
    if (e.kind === 'goal') {
      if (e.scorerId && !e.ownGoal) story.goals[e.scorerId] = (story.goals[e.scorerId] ?? 0) + 1;
      story.deficit.own = Math.max(story.deficit.own, st.rivalGoals - st.ownGoals);
      story.deficit.rival = Math.max(story.deficit.rival, st.ownGoals - st.rivalGoals);
      const family = storyOf(ctx, e, story);
      if (family && d) second(family, d.params);
      continue;
    }
    // The match opens with the weather.
    if (e.kind === 'periodStart' && e.phase === 'H1') {
      colour(`${CHRONICLE_NS}.weather.${ctx.weather.opening}`);
      continue;
    }
    const playing = e.period === 'H1' || e.period === 'H2' || e.period === 'ET1' || e.period === 'ET2';
    if (
      playing &&
      e.weight <= c.eligibleMaxWeight &&
      sinceColour >= c.minGap &&
      colourCount < c.maxPerMatch &&
      unit(`${ctx.matchId}:${e.seq}:colour`) < c.chance
    ) {
      const family = pickColour(ctx, st, e.seq);
      if (family) {
        st.lastFamily = family;
        colour(familyFor(ctx, `${CHRONICLE_NS}.curva.${family}`));
      }
    }
  }
  return lines;
}

/** Every template family the chronicle can use with our sector open (tests check them against the catalog). */
export function chronicleFamilies(): string[] {
  const NS = CHRONICLE_NS;
  const sides = ['own', 'rival'];
  const out: string[] = [];
  for (const k of ['normal', 'penalty', 'ownGoal', 'late', 'equalizer', 'lead', 'opener', 'comeback', 'reopen', 'corner'])
    for (const s of sides) out.push(`${NS}.goal.${k}.${s}`);
  for (const k of ['off', 'blocked', 'saved', ...WOODWORK_PARTS.map((p) => `woodwork.${p}`)])
    for (const s of sides) out.push(`${NS}.shot.${k}.${s}`);
  for (const k of ['saved', 'off', 'woodwork.post', 'woodwork.bar'])
    for (const s of sides) out.push(`${NS}.shot.penalty.${k}.${s}`);
  for (const k of ['yellow', 'secondYellow', 'red']) for (const s of sides) out.push(`${NS}.card.${k}.${s}`);
  for (const k of ['H1', 'H2', 'ET1', 'ET2', 'PENS']) out.push(`${NS}.period.start.${k}`);
  for (const k of ['H1', 'H2', 'ET1', 'ET2']) out.push(`${NS}.period.end.${k}`);
  out.push(`${NS}.stoppage`);
  for (const k of ['possession', 'attack', 'keyPass', 'corner', 'recovery', 'offside', 'foul', 'penaltyAwarded'])
    for (const s of sides) out.push(`${NS}.${k}.${s}`);
  for (const k of ['scored', 'missed']) for (const s of sides) out.push(`${NS}.shootoutKick.${k}.${s}`);
  for (const k of ['hatTrick', 'brace', 'against', 'derby']) for (const s of sides) out.push(`${NS}.story.${k}.${s}`);
  for (const k of ['attack', 'cover', 'fresh', 'booked', 'injury']) for (const s of sides) out.push(`${NS}.sub.${k}.${s}`);
  for (const k of ['off', 'short']) for (const s of sides) out.push(`${NS}.injury.${k}.${s}`);
  for (const k of ['start', 'siege', 'end']) for (const s of sides) out.push(`${NS}.spell.${k}.${s}`);
  for (const k of ['start', 'win', 'draw', 'loss']) out.push(`${NS}.derby.${k}`);
  for (const k of ['GK', 'DF', 'MF', 'FW']) out.push(`${NS}.fresh.${k}`);
  for (const k of ['win', 'draw', 'loss', 'comeback', 'collapse']) out.push(`${NS}.fullTime.${k}`);
  for (const k of ['up', 'down']) for (const s of sides) out.push(`${NS}.crowd.${k}.${s}`);
  for (const w of OPENINGS) out.push(`${NS}.weather.${w}`);
  for (const f of COLOUR_FAMILIES) if (f !== OUTSIDE) out.push(`${NS}.curva.${f}`);
  out.push(ANONYMOUS_KEY);
  return out;
}

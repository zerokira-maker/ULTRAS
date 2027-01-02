/** What the screen «Imprese» shows. Every text is a key of i18n with its params (gender in params.context). */
import { diffDays, type GameDate } from '@/core/date';
import type { TextParams, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Gender } from '@/data/schemas/people';
import type { CardKind, FinaleAim, ReplyHit, VentureId, VentureMode, VentureRisk } from '@/data/schemas/ventures';
import type { VentureError } from './commands';
import { finaleBlock, finaleChance } from './finale';
import { chanceOf, holds, moveBlock, riskOf, ventureDef, ventureParams } from './rules';
import type { VentureLine, VentureRecord, VentureRun } from './types';

type ID = string;

export interface TextRef {
  key: string;
  params: TextParams;
}

export interface VenturePlaceView {
  id: ID;
  icon: string;
  x: number;
  y: number;
  name: TextRef;
  about: TextRef;
  /** Moves he can make there now, people included. */
  open: number;
}

export interface VenturePersonView {
  id: ID;
  name: string;
  gender: Gender;
  age: number;
  foe: boolean;
  /** Club whose colours he wears. */
  clubId: ID;
  place: ID;
  role: TextRef;
  about: TextRef;
  /** What he has found out: texts of the cards about this person. */
  facts: TextRef[];
  open: number;
}

export interface VentureMoveView {
  id: ID;
  place: ID;
  person: ID | null;
  mode: VentureMode;
  /** Of today: attributes and alarm are in it. */
  risk: VentureRisk;
  evenings: number;
  money: number;
  title: TextRef;
  /** Cards it asks for. */
  needs: { name: TextRef; held: boolean }[];
  /** Tried and failed: it can be tried again. */
  failed: boolean;
  /** Why it cannot be made now. Moves made, burned or still unknown are not in the list. */
  blocked: VentureError | null;
}

export interface VentureCardView {
  id: ID;
  kind: CardKind;
  name: TextRef;
  text: TextRef;
  lost: boolean;
}

export interface VentureTheoryView {
  text: TextRef;
  /** Names of the clues held that speak for it. */
  clues: TextRef[];
}

export interface FinaleMoveView {
  id: ID;
  place: ID;
  aim: FinaleAim;
  risk: VentureRisk;
  minutes: number;
  title: TextRef;
  /** Cards it plays. Empty: always there. */
  needs: { name: TextRef; held: boolean }[];
  blocked: VentureError | null;
}

export interface FinaleView {
  title: TextRef;
  text: TextRef;
  goal: TextRef;
  threatLabel: TextRef;
  minutes: number;
  totalMinutes: number;
  turn: number;
  turns: number;
  progress: number;
  /** Progress that wins. */
  target: number;
  threat: number;
  /** Not used yet, those without their cards included. */
  moves: FinaleMoveView[];
  /** Oldest first. */
  log: { text: TextRef; how: 'ok' | 'ko' | 'wrong'; reply: TextRef | null; hit: ReplyHit | null; lost: TextRef | null }[];
}

export interface ActiveVentureView {
  id: VentureId;
  stage: VentureRun['stage'];
  title: TextRef;
  tagline: TextRef;
  /** The opening scene. */
  offer: TextRef;
  offerUntil: GameDate;
  /** What it ends with («L'udienza») and when. */
  deadline: TextRef;
  endsOn: GameDate;
  daysLeft: number;
  daysTotal: number;
  evenings: { total: number; left: number };
  counter: { label: TextRef; value: number; goal: number } | null;
  /** 0-100. */
  alarm: number;
  places: VenturePlaceView[];
  /** Met so far. */
  people: VenturePersonView[];
  moves: VentureMoveView[];
  cards: VentureCardView[];
  theories: VentureTheoryView[];
  /** Newest first. */
  log: { on: GameDate; kind: VentureLine['kind']; good: boolean; title: TextRef | null; text: TextRef }[];
  twist: TextRef | null;
  sacrifice: { text: TextRef; options: { id: ID; title: TextRef; text: TextRef; gives: TextRef[]; loses: TextRef[] }[] } | null;
  finale: FinaleView | null;
}

export interface VentureRecordView {
  id: VentureId;
  on: GameDate;
  outcome: VentureRecord['outcome'];
  title: TextRef;
  /** outcomes.<outcome>; null when refused or dropped. */
  text: TextRef | null;
  /** What was true. */
  reveal: TextRef | null;
}

export interface VenturesView {
  active: ActiveVentureView | null;
  /** Newest first. */
  done: VentureRecordView[];
  /** Stories in all. */
  total: number;
  /** Campo Nord is gone since. */
  lostGround: GameDate | null;
}

function activeView(world: World, data: GameData, run: VentureRun): ActiveVentureView | null {
  const def = ventureDef(data, run.id);
  if (!def) return null;
  const params = ventureParams(world, data, run);
  const text = (key: string): TextRef => ({ key: `venture.${def.id}.${key}`, params });
  const cardName = (id: string): TextRef => text(`cards.${id}.name`);
  const needs = (list: readonly string[]) => list.map((c) => ({ name: cardName(c), held: holds(run, c) }));
  const moves: VentureMoveView[] = def.moves.flatMap((m) => {
    const { listed, why } = moveBlock(world, def, run, m);
    if (!listed) return [];
    return {
      id: m.id,
      place: m.place,
      person: m.person ?? null,
      mode: m.mode,
      risk: riskOf(data, chanceOf(world, data, run, m)),
      evenings: m.evenings,
      money: m.money ?? 0,
      title: text(`moves.${m.id}.title`),
      needs: needs(m.needs),
      failed: run.moves[m.id]?.ok === false,
      blocked: why,
    };
  });
  const open = moves.filter((m) => m.blocked === null);
  const held = def.cards.filter((c) => holds(run, c.id));
  const f = run.finale;
  const cfg = data.balance.ventures.finale;
  const titleOf = (l: VentureLine): TextRef | null => (l.kind === 'move' || l.kind === 'sacrifice' ? text(l.key.replace(/\.[^.]+$/, '.title')) : null);
  return {
    id: def.id,
    stage: run.stage,
    title: text('title'),
    tagline: text('tagline'),
    offer: text('offer'),
    offerUntil: run.offerUntil,
    deadline: text('deadline'),
    endsOn: run.endsOn,
    daysLeft: Math.max(0, diffDays(world.date, run.endsOn)),
    daysTotal: Math.max(1, diffDays(run.startedOn ?? run.offeredOn, run.endsOn)),
    evenings: { ...run.evenings },
    counter: def.counter ? { label: text('counter'), value: Math.round((run.count * run.goal) / 100), goal: run.goal } : null,
    alarm: Math.round(run.alarm),
    places: def.places.map((p) => ({ ...p, name: text(`places.${p.id}.name`), about: text(`places.${p.id}.about`), open: open.filter((m) => m.place === p.id).length })),
    people: def.people
      .filter((p) => run.met.includes(p.id))
      .map((p) => ({
        id: p.id,
        name: p.name,
        gender: p.gender,
        age: p.age,
        foe: p.foe ?? false,
        clubId: p.rival && run.rivalId ? run.rivalId : world.followedClubId,
        place: p.place,
        role: text(`people.${p.id}.role`),
        about: text(`people.${p.id}.about`),
        facts: held.filter((c) => c.about === p.id).map((c) => text(`cards.${c.id}.text`)),
        open: open.filter((m) => m.person === p.id).length,
      })),
    moves,
    cards: def.cards
      .filter((c) => run.cards[c.id])
      .map((c) => ({ id: c.id, kind: c.kind, name: cardName(c.id), text: text(`cards.${c.id}.text`), lost: !holds(run, c.id) })),
    theories: def.truths.map((t) => ({
      text: text(`truths.${t.id}.theory`),
      clues: held.filter((c) => c.kind === 'clue' && c.points?.includes(t.id)).map((c) => cardName(c.id)),
    })),
    log: run.log.map((l) => ({ on: l.on, kind: l.kind, good: l.good, title: titleOf(l), text: text(l.key) })).reverse(),
    twist: run.twisted ? text(`twist.${run.truth}`) : null,
    sacrifice:
      run.stage === 'sacrifice'
        ? {
            text: text('sacrifice.text'),
            options: def.sacrifice.map((s) => ({
              id: s.id,
              title: text(`sacrifice.${s.id}.title`),
              text: text(`sacrifice.${s.id}.text`),
              gives: s.gives.filter((c) => !run.cards[c]).map(cardName),
              loses: s.loses.filter((c) => holds(run, c)).map(cardName),
            })),
          }
        : null,
    finale: f && {
      title: text('finale.title'),
      text: text('finale.text'),
      goal: text('finale.goal'),
      threatLabel: text('finale.threat'),
      minutes: f.minutes,
      totalMinutes: Math.max(def.finale.minutes, f.minutes),
      turn: f.turn,
      turns: cfg.turns,
      progress: Math.round(f.progress),
      target: cfg.target[def.id],
      threat: Math.round(f.threat),
      moves: def.finale.moves
        .filter((m) => !f.used.includes(m.id))
        .map((m) => ({
          id: m.id,
          place: m.place,
          aim: m.aim,
          risk: riskOf(data, finaleChance(world, data, f, m)),
          minutes: m.minutes,
          title: text(`finale.moves.${m.id}.title`),
          needs: needs(m.needs),
          blocked: finaleBlock(run, f, m),
        })),
      log: f.log.map((l) => ({
        text: text(`finale.moves.${l.moveId}.${l.how}`),
        how: l.how,
        reply: l.reply ? text(`finale.replies.${l.reply}`) : null,
        hit: l.hit,
        lost: l.lost ? cardName(l.lost) : null,
      })),
    },
  };
}

function recordView(world: World, data: GameData, r: VentureRecord): VentureRecordView {
  const params = ventureParams(world, data, { ...r, goal: r.goal ?? 0 });
  const text = (key: string): TextRef => ({ key: `venture.${r.id}.${key}`, params });
  const played = r.outcome !== 'refused' && r.outcome !== 'dropped';
  return {
    id: r.id,
    on: r.on,
    outcome: r.outcome,
    title: text('title'),
    text: played ? text(`outcomes.${r.outcome}`) : null,
    reveal: played && r.truth ? text(`truths.${r.truth}.reveal`) : null,
  };
}

export function getVentures(world: World, data: GameData): VenturesView {
  const state = world.ventures;
  return {
    active: state?.active ? activeView(world, data, state.active) : null,
    done: (state?.done ?? []).filter((r) => ventureDef(data, r.id)).map((r) => recordView(world, data, r)).reverse(),
    total: data.ventures.length,
    lostGround: state?.lostGround ?? null,
  };
}

/** In the snapshot while a story is on, for the shell. */
export interface VentureBrief {
  stage: VentureRun['stage'];
  eveningsLeft: number;
}

export function ventureBrief(world: World): VentureBrief | null {
  const a = world.ventures?.active;
  return a ? { stage: a.stage, eveningsLeft: a.stage === 'running' ? a.evenings.left : 0 } : null;
}

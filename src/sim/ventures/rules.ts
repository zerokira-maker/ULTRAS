/**
 * «Imprese»: pure reads shared by the evenings (run.ts), the finale (finale.ts), the arrival and the views. No RNG.
 *
 *   storyDay        today on the nominal length of the story, from 1: the stories tied to a match are stretched on it
 *   weekEvenings    evenings free from work and matches, less the ones he keeps for himself, within balance evenings
 *   moveBlock       why a move cannot be made now; listed = false: it is not even shown
 *   chanceOf        balance ventures.move; riskOf: the band the player reads
 */
import { addDays, diffDays, type GameDate } from '@/core/date';
import type { TextParams, World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { AttributeKey } from '@/data/schemas/people';
import { resultIndex, type VentureDef, type VentureId, type VentureMode, type VentureMoveDef, type VentureRisk } from '@/data/schemas/ventures';
import { plansToAttend } from '@/sim/career/attendance';
import { workOn } from '@/sim/career/work';
import { clubDef } from '@/sim/football/defs';
import { clamp } from '@/sim/football/math';
import { findMatch } from '@/sim/football/state';
import { activeGroup, protagonistGroupId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { canPay, getProtagonist } from '@/sim/members/people';
import { OWN_NAME } from '@/core/text';
import type { VentureError } from './commands';
import type { VentureRecord, VentureRun } from './types';

export const ventureDef = (data: GameData, id: VentureId): VentureDef | null => data.ventures.find((v) => v.id === id) ?? null;

/** His group, or the one he frequents; else the one that leads the curva. */
export const hisGroup = (world: World): Group | null =>
  activeGroup(world, protagonistGroupId(world)) ?? activeGroup(world, world.fanbases[world.followedClubId]?.hegemonGroupId);

/** Name of the group that leads another fanbase. */
export function leadingName(world: World, data: GameData, clubId: string): string {
  const fb = world.fanbases[clubId];
  const all = [...(fb?.groupIds ?? []).flatMap((id) => world.groups[id] ?? []), ...(fb?.aggregateGroups ?? [])];
  return (all.find((g) => g.id === fb?.hegemonGroupId) ?? all[0])?.name ?? clubDef(data, clubId).name;
}

const given = (name: string): string => name.split(' ')[0]!;
const vowel = (name: string): boolean => /^[aeiou]/i.test(name);

/** Somebody of the story has his first name: who, and the name he goes by in this game. An initial of the same kind keeps the sentences right. */
export function namesake(world: World, data: GameData, id: VentureId): { from: string; to: string } | null {
  const me = getProtagonist(world).firstName.trim().toLowerCase();
  const who = ventureDef(data, id)?.people.find((p) => given(p.name).toLowerCase() === me);
  if (!who) return null;
  const from = given(who.name);
  const taken = new Set(data.ventures.flatMap((v) => v.people.map((p) => given(p.name))));
  const pool = data.names.it.find((n) => n.nationality === 'IT');
  const to = (who.gender === 'f' ? pool?.givenFemale : pool?.given)?.find((n) => !taken.has(n) && vowel(n) === vowel(from));
  return to ? { from, to } : null;
}

/** VENTURE_PARAMS of a story, under way or over. Never an undefined one. */
export function ventureParams(world: World, data: GameData, run: Pick<VentureRun | VentureRecord, 'id' | 'rivalId' | 'rivalGroup' | 'goal'>): TextParams {
  const p = getProtagonist(world);
  const us = clubDef(data, world.followedClubId);
  const same = namesake(world, data, run.id);
  const them = run.rivalId ? clubDef(data, run.rivalId) : null;
  return {
    context: p.gender,
    // Marked, so that his own name is told from that of his namesake (i18n/index.ts, namesakes).
    me: same ? p.firstName + OWN_NAME : p.firstName,
    ...(same && { alias: `${same.from}>${same.to}` }),
    club: us.name,
    city: us.city,
    group: hisGroup(world)?.name ?? us.name,
    ...(them && { rival: them.name, rivalCity: them.city, rivalGroup: run.rivalGroup ?? them.name }),
    ...(run.goal ? { goal: run.goal } : {}),
  };
}

export function storyDay(def: VentureDef, run: VentureRun, date: GameDate): number {
  if (!run.startedOn) return 1;
  return 1 + (diffDays(run.startedOn, date) * def.days) / Math.max(1, diffDays(run.startedOn, run.endsOn));
}

export function weekEvenings(world: World, data: GameData, from: GameDate, endsOn: GameDate): number {
  const cfg = data.balance.ventures.evenings;
  const p = getProtagonist(world);
  const days = Math.min(7, diffDays(from, endsOn));
  const last = addDays(from, days - 1);
  const atTheMatch = new Set(
    world.agenda.flatMap((e) => {
      if (e.kind !== 'match' || !e.refId || e.date < from || e.date > last) return [];
      const m = findMatch(world, e.refId)?.match;
      return m && plansToAttend(world, p, m) ? [e.date] : [];
    }),
  );
  let free = 0;
  for (let i = 0; i < days; i++) {
    const day = addDays(from, i);
    const work = workOn(world, data, p, day);
    if (!atTheMatch.has(day) && !(work && work.to > cfg.busyAfter)) free += 1;
  }
  return Math.min(days, clamp(free - Math.round((cfg.own * days) / 7), cfg.min, cfg.max));
}

/** The match of today that waits for the finale of his story: it starts two hours before kick-off. */
export function finaleBefore(world: World): string | null {
  const run = world.ventures?.active;
  return run && (run.stage === 'sacrifice' || run.stage === 'finale') ? run.matchId : null;
}

export const holds = (run: VentureRun, card: string): boolean => !!run.cards[card] && !run.cards[card]!.lost;
export const heldCards = (run: VentureRun): string[] => Object.keys(run.cards).filter((c) => holds(run, c));

/** Moves and cards the adversary has burned so far. */
export const burned = (def: VentureDef, run: VentureRun, what: 'moves' | 'cards'): Set<string> =>
  new Set(def.plan.filter((s) => run.plan.includes(s.id)).flatMap((s) => s.burns[what]));

/** Made, burned, out of time, or with somebody he has not met: the notebook does not show it. */
export function moveBlock(world: World, def: VentureDef, run: VentureRun, m: VentureMoveDef): { listed: boolean; why: VentureError | null } {
  if (run.moves[m.id]?.ok) return { listed: false, why: 'done' };
  if (m.person && !run.met.includes(m.person)) return { listed: false, why: 'unknown' };
  const day = storyDay(def, run, world.date);
  if (burned(def, run, 'moves').has(m.id) || (m.until !== undefined && day >= m.until + 1)) return { listed: false, why: 'gone' };
  const blocked = (why: VentureError | null) => ({ listed: true, why });
  if (run.stage !== 'running') return blocked('stage');
  if (m.from !== undefined && day < m.from) return blocked('notYet');
  // Gone wrong: another week must come.
  const last = run.moves[m.id];
  if (last && run.weekOf && last.on >= run.weekOf) return blocked('later');
  if (!m.needs.every((c) => holds(run, c))) return blocked('cards');
  if (m.evenings > run.evenings.left) return blocked('evenings');
  return blocked(m.money && !canPay(getProtagonist(world), m.money) ? 'money' : null);
}

const MODE_ATTRIBUTES: Record<VentureMode, readonly AttributeKey[]> = {
  calm: ['communication', 'negotiation', 'sociability'],
  hard: ['physique', 'courage', 'composure'],
  offer: ['contacts', 'negotiation'],
  stealth: ['discretion'],
};

/** Mean of the attributes of a mode; stealth also leans on how reliable he is. */
export function skillOf(world: World, mode: VentureMode): number {
  const { attributes, hidden } = getProtagonist(world);
  const list = [...MODE_ATTRIBUTES[mode].map((k) => attributes[k]), ...(mode === 'stealth' ? [hidden.reliability] : [])];
  return list.reduce((a, b) => a + b, 0) / list.length;
}

export function chanceOf(world: World, data: GameData, run: VentureRun, m: Pick<VentureMoveDef, 'mode' | 'risk'>): number {
  const cfg = data.balance.ventures.move;
  return clamp(cfg.chance[m.risk] + (cfg.attribute * (skillOf(world, m.mode) - 10)) / 10 - (cfg.alarm * run.alarm) / 100, cfg.min, cfg.max);
}

export function riskOf(data: GameData, chance: number): VentureRisk {
  const { low, medium, high } = data.balance.ventures.move.chance;
  return chance >= (low + medium) / 2 ? 'low' : chance >= (medium + high) / 2 ? 'medium' : 'high';
}

export const resultOf = (def: VentureMoveDef, truth: string) => ({ index: resultIndex(def, truth), result: def.results[resultIndex(def, truth)] });

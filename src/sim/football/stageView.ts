/**
 * What the 2D pitch needs to stage a match being played (sez. 16.5): line-ups, crowd, chants and the
 * choreography of the day. Read-only: nothing is drawn from an RNG and nothing is written in the World.
 * Formations and shirt numbers exist only here, for the drawing: the engine does not know them.
 */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { ChantType, ChoreographyKind } from '@/data/schemas/matchday';
import { FORMATION_IDS, type FormationId, type Formations } from '@/data/schemas/presentation';
import { supportTermsFor } from '@/sim/support';
import { initialBench } from './bench';
import { hash32 } from './chronicle';
import { clamp } from './math';
import { clubState, findMatch, tierOfClub } from './state';
import type { Side } from './liveTypes';

export interface StagePerson {
  /** Place in the formation (0 = goalkeeper). A footballer of the bench shares the place of his role. */
  slot: number;
  number: number;
  /** Family name, for the label on the pitch. */
  name: string;
  /** For his looks (ui/art). */
  age: number;
  nationality: string;
}

export interface StageSide {
  formation: FormationId;
  /** By footballer id. */
  people: Record<string, StagePerson>;
  /** Supporters of this side in the stand, and how full it looks (0-1, against a full home curva). */
  attendance: { people: number; fill: number };
}

export interface MatchStageView {
  matchId: string;
  home: StageSide;
  away: StageSide;
  /** By chant id: what it sounds like and how many match minutes it lasts. */
  chants: Record<string, { type: ChantType; minutes: number }>;
  /** The choreography planned by our curva. */
  choreography: ChoreographyKind | null;
}

/** Always the same formation for a club. */
export const formationOf = (clubId: string): FormationId =>
  FORMATION_IDS[hash32(`${clubId}:formation`) % FORMATION_IDS.length] as FormationId;

/** Places and shirt numbers of a squad: each to a free place of his role, then wherever there is room. */
export function lineUp(
  squad: readonly { id: string; position: string; name: string; age: number; nationality: string }[],
  formation: FormationId,
  cfg: Formations,
  /** Who starts on the bench (bench.ts). */
  onBench: readonly string[] = [],
): Record<string, StagePerson> {
  const slots = cfg.formations[formation];
  const taken = new Set<number>();
  const out: Record<string, StagePerson> = {};
  const seat = (f: (typeof squad)[number], fits: (position: string) => boolean): boolean => {
    const slot = slots.findIndex((s, i) => !taken.has(i) && fits(s.position));
    if (slot < 0) return false;
    taken.add(slot);
    out[f.id] = { slot, number: (slots[slot] as (typeof slots)[number]).number, name: f.name, age: f.age, nationality: f.nationality };
    return true;
  };
  const left = squad.filter((f) => onBench.includes(f.id) || !seat(f, (p) => p === f.position));
  const bench = left.filter((f) => f.position === 'GK' || onBench.includes(f.id) || !seat(f, (p) => p !== 'GK'));
  bench.forEach((f, i) => {
    const same = slots.map((s, slot) => ({ s, slot })).filter(({ s }) => s.position === f.position);
    const place = same[i % Math.max(1, same.length)]?.slot ?? 0;
    out[f.id] = { slot: place, number: cfg.benchNumbers[i % cfg.benchNumbers.length] as number, name: f.name, age: f.age, nationality: f.nationality };
  });
  return out;
}

export function getMatchStage(world: World, data: GameData, cfg: Formations, matchId?: string): MatchStageView | null {
  const id = matchId ?? world.liveMatch?.matchId;
  const match = id ? findMatch(world, id)?.match : undefined;
  if (!match) return null;
  const live = world.liveMatch?.matchId === match.id ? world.liveMatch : null;
  const reference = data.balance.support.presence.referenceByTier;
  const full = reference[tierOfClub(world, data, match.home) - 1] ?? reference[reference.length - 1] ?? 1;
  const followed: Side = match.home === world.followedClubId ? 'home' : 'away';
  const side = (which: Side): StageSide => {
    const clubId = which === 'home' ? match.home : match.away;
    const formation = formationOf(clubId);
    // Same order as the engine: the same men start.
    const squad = clubState(world, clubId)
      .footballerIds.map((fid) => world.footballers[fid])
      .filter((f) => f !== undefined)
      .map((f) => ({ id: f.id, position: f.position, name: f.lastName, age: f.age, nationality: f.nationality }));
    // The sector is empty: closed to us, or closed to who travels.
    const empty = (live?.guestsOut && which === 'away') || (live?.curvaOut && which === followed);
    const people = empty ? 0 : supportTermsFor(world, data, match, which).present;
    return { formation, people: lineUp(squad, formation, cfg, initialBench(squad)), attendance: { people, fill: clamp(people / full, 0, 1) } };
  };
  const planned = world.matchdayPlans[match.id]?.choreographyId ?? null;
  return {
    matchId: match.id,
    home: side('home'),
    away: side('away'),
    chants: Object.fromEntries(data.content.chants.chants.map((c) => [c.id, { type: c.type, minutes: c.durationMinutes }])),
    choreography: data.content.choreographies.choreographies.find((c) => c.id === planned)?.kind ?? null,
  };
}

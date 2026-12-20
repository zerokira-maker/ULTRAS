/**
 * Generation of members (NPC) and of the protagonist's base attributes.
 * Pure functions of (rng, data): callers pass a dedicated RNG stream.
 */
import type { Rng } from '@/core/rng';
import type { GameDate } from '@/core/date';
import { newId, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import {
  ATTRIBUTE_KEYS,
  HIDDEN_KEYS,
  type AnyAttributeKey,
  type AttributeKey,
  type Gender,
  type HiddenKey,
  type Ideology,
} from '@/data/schemas/people';
import { clamp, normal } from '@/sim/football/math';
import { positionAxis } from '@/sim/ideology/math';
import { ATTRIBUTE_MAX, ATTRIBUTE_MIN } from './growth';
import type { Member } from './types';

export interface PersonName {
  firstName: string;
  lastName: string;
}

/** Italian name of the given gender (female names from the IT pool's givenFemale). */
export function generatePersonName(data: GameData, rng: Rng, gender: Gender): PersonName {
  const pool = data.names.it.find((p) => p.nationality === 'IT') ?? data.names.it[0];
  if (!pool) throw new Error('No IT name pool');
  const given = gender === 'f' && pool.givenFemale ? pool.givenFemale : pool.given;
  return { firstName: rng.pick(given), lastName: rng.pick(pool.family) };
}

function draw(rng: Rng, mean: number, stdev: number): number {
  return Math.round(clamp(normal(rng, mean, stdev), ATTRIBUTE_MIN, ATTRIBUTE_MAX));
}

/** Visible attributes: N(mean, stdev) + bonus on `keyAttributes`. Always draws in ATTRIBUTE_KEYS order. */
export function generateAttributes(
  rng: Rng,
  mean: number,
  stdev: number,
  bonus: { keys: readonly AnyAttributeKey[]; amount: number } = { keys: [], amount: 0 },
): Record<AttributeKey, number> {
  const out = {} as Record<AttributeKey, number>;
  for (const k of ATTRIBUTE_KEYS)
    out[k] = draw(rng, mean + (bonus.keys.includes(k) ? bonus.amount : 0), stdev);
  return out;
}

export function generateHidden(
  rng: Rng,
  mean: number,
  stdev: number,
  bonus: { keys: readonly AnyAttributeKey[]; amount: number } = { keys: [], amount: 0 },
): Record<HiddenKey, number> {
  const out = {} as Record<HiddenKey, number>;
  for (const k of HIDDEN_KEYS) out[k] = draw(rng, mean + (bonus.keys.includes(k) ? bonus.amount : 0), stdev);
  return out;
}

export interface NpcOptions {
  groupId: string;
  /** Primary first. Used for age, respect and attribute bonuses. */
  roles: string[];
  city: string;
  joinedOn: GameDate;
  yearsInGroup: number;
  /** Exact ideology (recruitment). Wins over ideologyLean. */
  ideology?: Ideology;
  /**
   * Group lean for generation: position -2..2 and intensity; the member is drawn
   * around it (balance ideology.members). Default: apolitical, defaultIntensity.
   */
  ideologyLean?: { position: number; intensity: number };
  /** Overrides balance members.ageByLevel. */
  ageRange?: { min: number; max: number };
}

/** Starting attachment to the group (balance members.attachment). */
export function initialAttachment(data: GameData, loyalty: number): number {
  const cfg = data.balance.members.attachment;
  return Math.round(clamp(cfg.base + loyalty * cfg.fromLoyalty, 0, 100));
}

/** Ideology drawn around a lean (symmetric noise). */
export function drawIdeology(
  data: GameData,
  rng: Rng,
  lean: { position: number; intensity: number },
): Ideology {
  const cfg = data.balance.ideology.members;
  const position = normal(rng, lean.position, cfg.positionStdev);
  const intensity = Math.round(clamp(normal(rng, lean.intensity, cfg.intensityStdev), 0, 100));
  return { axis: positionAxis(position), intensity };
}

/** Generates an NPC member and stores it in world.members (no relations). Does NOT add it to the group: callers do. */
export function generateNpcMember(world: World, data: GameData, rng: Rng, opts: NpcOptions): Member {
  const cfg = data.balance.members;
  const defs = data.content.roles.roles;
  const roleDefs = opts.roles.map((id) => defs.find((r) => r.id === id)).filter((r) => r !== undefined);
  const level = roleDefs.reduce((max, r) => Math.max(max, r.level), 0);
  const keys = roleDefs.flatMap((r) => r.keyAttributes);
  const gender: Gender = rng.chance(cfg.femaleShare) ? 'f' : 'm';
  const ageRange = opts.ageRange ?? cfg.ageByLevel[level] ?? { min: 18, max: 40 };
  const mean = cfg.attributes.mean + cfg.attributes.levelBonus * level;
  const bonus = { keys, amount: cfg.attributes.roleKeyBonus };
  const member: Member = {
    id: newId(world, 'mem'),
    ...generatePersonName(data, rng, gender),
    gender,
    age: rng.int(ageRange.min, ageRange.max),
    residence: { city: opts.city, neighbourhood: null },
    attributes: generateAttributes(rng, mean, cfg.attributes.stdev, bonus),
    hidden: generateHidden(rng, cfg.hidden.mean, cfg.hidden.stdev, bonus),
    progress: {},
    status: {
      respect: Math.round(
        clamp((cfg.respectByLevel[level] ?? 10) + rng.range(-cfg.respectNoise, cfg.respectNoise), 0, 100),
      ),
      morale: cfg.startingMorale,
      availability: 100,
      heat: 0,
      condition: 100,
      injuryUntil: null,
      daspo: null,
      attachment: 0,
    },
    groupId: opts.groupId,
    roles: [...opts.roles],
    joinedOn: opts.joinedOn,
    yearsInGroup: opts.yearsInGroup,
    attendance: { home: 0, away: 0, career: 0, season: { home: 0, away: 0 } },
    factionId: null,
    ideology: { axis: 'apolitical', intensity: 0 },
    ideologyDrift: 0,
    life: { married: false, children: 0, workAway: false, illUntil: null },
    historic: false,
    leftOn: null,
  };
  member.status.attachment = initialAttachment(data, member.attributes.loyalty);
  member.ideology = opts.ideology
    ? { ...opts.ideology }
    : drawIdeology(
        data,
        rng,
        opts.ideologyLean ?? { position: 0, intensity: data.balance.ideology.members.defaultIntensity },
      );
  world.members[member.id] = member;
  return member;
}

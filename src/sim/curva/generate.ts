/**
 * Curva generation (sez. 13, 25). Balance: group.json `generation`.
 *
 * generateFollowedCurva(world, data, rng): string[]
 *   2-6 DETAILED groups for world.followedClubId (createGroup): the historic ones of
 *   data.world.groups.historic first, the rest from namePatterns. The first group is the
 *   hegemon (about 70 members + baseMembers, high respect): the protagonist frequents it
 *   (decision B). The others have about 25 members. Roles are filled by capacity and level
 *   (group-leader always), members drawn around the group's political lean (symmetric
 *   weights, no side favoured), initial relations (random mates, board clique).
 *   Returns the detailed group ids, hegemon first.
 *
 * generateAggregateFanbases(world, data, rng)
 *   Every other club: 2-5 lightweight AggregateGroup entries (no Member records).
 *
 * regenerateLegacyCurva(world, data)
 *   v3 -> v4 migration: a pure function of world.seed. KEEPS the protagonist and every
 *   existing group and member: the existing groups are grown to the generation sizes
 *   (the protagonist's one becomes the 70-member hegemon), missing groups are created,
 *   aggregate fanbases of the other clubs are generated. Clears CURVA_REGEN_FLAG.
 */
import { addDays, DAYS_PER_YEAR, year } from '@/core/date';
import { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Ideology } from '@/data/schemas/people';
import type { RoleDef } from '@/data/schemas/content';
import { ROLE } from '@/data/schemas/content';
import { roleCapacity, roleDef } from '@/sim/career/roles';
import { clubDef } from '@/sim/football/defs';
import { clamp, normal } from '@/sim/football/math';
import { updateCohesion } from '@/sim/group/cohesion';
import { createGroup } from '@/sim/group/create';
import { recomputeFactions } from '@/sim/group/factions';
import { groupMembers } from '@/sim/group/queries';
import type { Group, Headquarters } from '@/sim/group/types';
import { deriveGroupIdeology } from '@/sim/ideology/group';
import { positionAxis } from '@/sim/ideology/math';
import { generateNpcMember } from '@/sim/members/generate';
import { getRelation, setRelation } from '@/sim/members/relations';
import type { Protagonist } from '@/sim/members/types';
import { createAggregateGroup, ensureFanbase } from './create';
import { computeHegemon, refreshFanbaseAggregate } from './hegemony';
import { updateCurvaRelations } from './relations';

const ACTIVE_MEMBER = 'active-member';

/** Set by the v3 -> v4 migration: the save still has the M2 minimal curva. */
export const CURVA_REGEN_FLAG = 'sys.curvaRegenPending';

/** Salt of the legacy regeneration stream (a constant of the code). */
const REGEN_SALT = 0x4c75_0a03;

interface Range {
  min: number;
  max: number;
}

const intIn = (rng: Rng, r: Range): number => rng.int(r.min, r.max);
const floatIn = (rng: Rng, r: Range): number => Math.round(r.min + rng.float() * (r.max - r.min));

/** Index drawn with the given non-negative weights. */
function weighted(rng: Rng, weights: readonly number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let x = rng.float() * total;
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i] as number;
    if (x < 0) return i;
  }
  return weights.length - 1;
}

interface Lean {
  position: number;
  intensity: number;
}

/** Political lean of a generated group: symmetric position weights, intensity independent of the side. */
function drawLean(data: GameData, rng: Rng): Lean {
  const cfg = data.balance.group.generation.ideology;
  const position = weighted(rng, cfg.positionWeights) - 2;
  const intensity = Math.round(clamp(normal(rng, cfg.intensityMean, cfg.intensityStdev), 0, 100));
  return { position, intensity };
}

const HQ_LEVELS: (Headquarters['level'] | null)[] = [null, 'garage', 'small', 'full'];

function usedNames(world: World, clubId: string): Set<string> {
  const out = new Set<string>();
  for (const g of Object.values(world.groups)) if (g.clubId === clubId) out.add(g.name);
  for (const g of world.fanbases[clubId]?.aggregateGroups ?? []) out.add(g.name);
  return out;
}

export function pickName(world: World, data: GameData, rng: Rng, clubId: string): string {
  const city = clubDef(data, clubId).city;
  const used = usedNames(world, clubId);
  const patterns = data.world.groups.namePatterns.map((p) => p.replace('{city}', city));
  const free = patterns.filter((n) => !used.has(n));
  if (free.length > 0) return rng.pick(free);
  const base = rng.pick(patterns);
  for (let i = 2; ; i++) if (!used.has(`${base} ${i}`)) return `${base} ${i}`;
}

/** Group-scope roles to fill at generation, highest level first. */
function fillableRoles(data: GameData): RoleDef[] {
  return data.content.roles.roles
    .filter((r) => !r.base && !r.auto && r.level >= 1 && r.scope === 'group')
    .sort((a, b) => b.level - a.level || a.order - b.order);
}

interface PopulateOptions {
  /** Total detailed members to reach. */
  size: number;
  lean: Lean;
  /** A group born today: everybody joins now, with these ages, along its line. */
  born?: { age: Range; ideology: () => Ideology };
}

/**
 * Grows a group to `size` detailed members: missing role holders by capacity (scaled by
 * the level's fill share), then active members and card holders. Existing members stay.
 * Adds the initial relations of the new members.
 */
export function populateGroup(world: World, data: GameData, rng: Rng, group: Group, opts: PopulateOptions): void {
  const cfg = data.balance.group.generation;
  const club = clubDef(data, group.clubId);
  const startYear = year(world.date);
  const maxYears = Math.max(1, startYear - group.founded);
  const before = new Set(group.memberIds);

  const spawn = (roleId: string): void => {
    const def = roleDef(data, roleId);
    const sen = cfg.followed.seniority;
    const minYears = Math.ceil(def.requires.minDaysInGroup / DAYS_PER_YEAR);
    const years = Math.min(
      maxYears,
      Math.max(
        minYears,
        rng.int(Math.floor(def.level * sen.perLevelMin), Math.ceil(def.level * sen.perLevelMax) + sen.extra),
      ),
    );
    const m = generateNpcMember(world, data, rng, {
      groupId: group.id,
      roles: [roleId],
      city: club.city,
      joinedOn: addDays(world.date, -(years * DAYS_PER_YEAR + rng.int(0, sen.joinJitterDays))),
      yearsInGroup: years,
      ideologyLean: opts.lean,
      ...(opts.born && { joinedOn: world.date, yearsInGroup: 0, ageRange: opts.born.age, ideology: opts.born.ideology() }),
    });
    if (m.status.respect < def.requires.minRespect)
      m.status.respect = Math.min(100, def.requires.minRespect + rng.int(0, 6));
    group.memberIds.push(m.id);
    (group.roles[roleId] ??= []).push(m.id);
  };

  for (const def of fillableRoles(data)) {
    // Capacity at the TARGET size (the roles' capacity grows with the membership).
    const probe = { ...group, memberIds: new Array<string>(opts.size).fill('') } as Group;
    const cap = roleCapacity(def, probe);
    const fill = cfg.followed.roleFill[def.level] ?? 0;
    let target = cap === null ? 1 : Math.ceil(cap * fill);
    if (def.id === ROLE.groupLeader) target = 1;
    if (opts.size < 12 && def.level <= 2) target = Math.min(target, 1);
    let held = (group.roles[def.id] ?? []).length;
    while (held < target && group.memberIds.length < opts.size) {
      spawn(def.id);
      held += 1;
    }
  }
  while (group.memberIds.length < opts.size) {
    spawn(rng.chance(cfg.followed.activeMemberShare) ? ACTIVE_MEMBER : ROLE.cardHolder);
  }

  // Initial relations of the newly generated members.
  const all = [...group.memberIds];
  const fresh = all.filter((id) => !before.has(id));
  for (const id of fresh) {
    for (let k = 0; k < cfg.relations.perMember; k++) {
      const other = all[rng.int(0, all.length - 1)] as string;
      if (other === id || getRelation(world, id, other) !== 0) continue;
      setRelation(world, id, other, Math.round(normal(rng, cfg.relations.mean, cfg.relations.stdev)));
    }
  }
  const board = groupMembers(world, group).filter((m) =>
    m.roles.some((r) => roleDef(data, r).level >= 4),
  );
  for (let i = 0; i < board.length; i++) {
    for (let j = i + 1; j < board.length; j++) {
      const a = board[i]!.id;
      const b = board[j]!.id;
      if (!fresh.includes(a) && !fresh.includes(b)) continue;
      setRelation(world, a, b, Math.round(normal(rng, cfg.relations.boardMean, cfg.relations.boardStdev)));
    }
  }
}

export function finishGroup(world: World, data: GameData, group: Group): void {
  deriveGroupIdeology(world, data, group, { resetHistory: true });
  recomputeFactions(world, data, group);
  updateCohesion(world, data, group);
}

function finishCurva(world: World, data: GameData, clubId: string): void {
  const fb = world.fanbases[clubId];
  if (!fb) return;
  updateCurvaRelations(world, data, clubId);
  fb.hegemonGroupId = computeHegemon(world, data, clubId);
  refreshFanbaseAggregate(world, clubId);
}

interface NewDetailedGroup {
  hegemon: boolean;
  historicIndex: number | null;
}

function createDetailedGroup(
  world: World,
  data: GameData,
  rng: Rng,
  clubId: string,
  spec: NewDetailedGroup,
): Group {
  const cfg = data.balance.group.generation.followed;
  const club = clubDef(data, clubId);
  const historic = spec.historicIndex === null ? undefined : data.world.groups.historic.filter((g) => g.clubId === clubId)[spec.historicIndex];
  const lean = drawLean(data, rng);
  const hqIndex = weighted(rng, spec.hegemon ? cfg.hqWeights.hegemon : cfg.hqWeights.other);
  const level = HQ_LEVELS[hqIndex] ?? null;
  const stat = (r: Range): number => floatIn(rng, r);
  const group = createGroup(world, data, {
    clubId,
    name: historic?.name ?? pickName(world, data, rng, clubId),
    founded: historic?.founded ?? year(world.date) - intIn(rng, cfg.foundedYearsAgo),
    colors: historic?.colors ?? (spec.hegemon || rng.chance(cfg.normalColorsChance) ? [club.colors[0], club.colors[1]] : [club.colors[1], club.colors[0]]),
    stats: {
      respect: stat(spec.hegemon ? cfg.hegemonRespect : cfg.otherRespect),
      reputation: stat(cfg.reputation),
      publicImage: stat(cfg.publicImage),
      cohesion: stat(cfg.cohesion),
      heat: stat(cfg.heat),
    },
    hq: level ? { level } : null,
    treasury: spec.hegemon ? data.balance.economy.startingTreasury : floatIn(rng, cfg.otherTreasury),
    legalFund: data.balance.economy.startingLegalFund,
    baseMembers: intIn(rng, spec.hegemon ? cfg.hegemonBaseMembers : cfg.otherBaseMembers),
    ideology: { axis: positionAxis(lean.position), intensity: lean.intensity },
  });
  populateGroup(world, data, rng, group, {
    size: intIn(rng, spec.hegemon ? cfg.hegemonMembers : cfg.otherMembers),
    lean,
  });
  finishGroup(world, data, group);
  return group;
}

export function generateFollowedCurva(world: World, data: GameData, rng: Rng): string[] {
  const clubId = world.followedClubId;
  ensureFanbase(world, clubId);
  const cfg = data.balance.group.generation.followed;
  const historicCount = data.world.groups.historic.filter((g) => g.clubId === clubId).length;
  const count = Math.min(cfg.maxGroups, Math.max(historicCount, intIn(rng, cfg.groupCount)));
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const g = createDetailedGroup(world, data, rng, clubId, {
      hegemon: i === 0,
      historicIndex: i < historicCount ? i : null,
    });
    ids.push(g.id);
  }
  finishCurva(world, data, clubId);
  return ids;
}

export function generateAggregateFanbases(world: World, data: GameData, rng: Rng): void {
  const cfg = data.balance.group.generation.aggregate;
  for (const club of data.world.clubs.clubs) {
    if (club.id === world.followedClubId) continue;
    const fb = ensureFanbase(world, club.id);
    if (fb.aggregateGroups.length > 0) continue;
    const n = intIn(rng, cfg.groupCount);
    const total = Math.round(intIn(rng, cfg.curvaSize) * (cfg.sizeStrengthBase + club.strength / 100));
    const lead = cfg.leadShare.min + rng.float() * (cfg.leadShare.max - cfg.leadShare.min);
    const weights = Array.from({ length: n - 1 }, () => cfg.weightFloor + rng.float());
    const wSum = weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < n; i++) {
      const share = i === 0 ? lead : ((1 - lead) * (weights[i - 1] as number)) / wSum;
      const lean = drawLean(data, rng);
      const respect = floatIn(rng, cfg.respect);
      createAggregateGroup(world, data, club.id, {
        name: pickName(world, data, rng, club.id),
        founded: year(world.date) - intIn(rng, cfg.foundedYearsAgo),
        colors: [club.colors[0], club.colors[1]],
        size: Math.max(cfg.minGroupSize, Math.round(total * share)),
        stats: {
          respect: Math.min(100, respect + (i === 0 ? cfg.leadRespectBonus : 0)),
          reputation: floatIn(rng, cfg.reputation),
          publicImage: floatIn(rng, cfg.publicImage),
          cohesion: floatIn(rng, cfg.cohesion),
          heat: floatIn(rng, cfg.heat),
        },
        ideology: { axis: positionAxis(lean.position), intensity: lean.intensity },
      });
    }
    refreshFanbaseAggregate(world, club.id);
  }
}

export function regenerateLegacyCurva(world: World, data: GameData): void {
  const rng = Rng.fromSeed(((world.seed as number) ^ REGEN_SALT) >>> 0);
  const clubId = world.followedClubId;
  const cfg = data.balance.group.generation.followed;
  ensureFanbase(world, clubId);
  const protagonist = world.members[world.protagonistId] as Protagonist | undefined;
  const homeId = protagonist?.groupId ?? protagonist?.career?.affiliatedGroupId ?? null;
  const existing = Object.values(world.groups).filter((g) => g.clubId === clubId && !g.dissolvedOn);

  const hegemon = existing.find((g) => g.id === homeId) ?? existing[0];
  for (const g of existing) {
    const lean = {
      position: g.ideologyPosition,
      intensity: g.ideology.intensity || data.balance.ideology.members.defaultIntensity,
    };
    const isHome = g === hegemon;
    populateGroup(world, data, rng, g, { size: intIn(rng, isHome ? cfg.hegemonMembers : cfg.otherMembers), lean });
    if (g.baseMembers === 0) g.baseMembers = intIn(rng, isHome ? cfg.hegemonBaseMembers : cfg.otherBaseMembers);
    finishGroup(world, data, g);
  }
  const target = Math.min(cfg.maxGroups, Math.max(existing.length, intIn(rng, cfg.groupCount)));
  for (let i = existing.length; i < target; i++)
    createDetailedGroup(world, data, rng, clubId, { hegemon: existing.length === 0 && i === 0, historicIndex: null });

  generateAggregateFanbases(world, data, rng);
  finishCurva(world, data, clubId);
  delete world.flags[CURVA_REGEN_FLAG];
}

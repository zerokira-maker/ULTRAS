/**
 * New game: the protagonist (sez. 25: name, gender, age, job/study, neighbourhood,
 * ideology, partner), the followed curva (generateFollowedCurva) and the aggregate
 * fanbases of the other clubs (generateAggregateFanbases), sim/curva/generate.ts.
 * The protagonist starts frequenting the hegemon group (decision B).
 *
 * Uses its own RNG stream derived from the seed (like football worldgen), so the
 * people world is a pure function of (seed, data, setup).
 *
 * UI: validate the form with protagonistSetupSchema + validateProtagonistSetup()
 * (the worker's newGame does it too and rejects with the returned error key).
 */
import { z } from 'zod';
import { addDays } from '@/core/date';
import { Rng } from '@/core/rng';
import { newId, type World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { neighbourhoodsOf } from '@/data/neighbourhoods';
import { idSchema } from '@/data/schemas/common';
import { ROLE } from '@/data/schemas/content';
import { genderSchema, ideologySchema, type Gender } from '@/data/schemas/people';
import { clubDef } from '@/sim/football/defs';
import { defaultFollowedClubId } from '@/sim/football/worldgen';
import { newPurse } from '@/sim/economy/purse';
import { clamp, normal } from '@/sim/football/math';
import { generateAggregateFanbases, generateFollowedCurva } from '@/sim/curva/generate';
import { computeHegemon, refreshFanbaseAggregate } from '@/sim/curva/hegemony';
import {
  generateAttributes,
  generateHidden,
  generatePersonName,
  initialAttachment,
} from '@/sim/members/generate';
import { setRelation } from '@/sim/members/relations';
import type { Protagonist } from '@/sim/members/types';
import { generalAvailability } from './job';
import { coupleOf, meetPerson } from './partner';

/** Salt of the people-generation stream (a constant of the code, not a balance value). */
const PEOPLE_SALT = 0x9e09_1e02;

export const protagonistSetupSchema = z.object({
  firstName: z.string().trim().min(1).max(30).optional(),
  lastName: z.string().trim().min(1).max(30).optional(),
  gender: genderSchema.optional(),
  age: z.number().int().optional(),
  /** Occupation id (balance/career.json occupations). */
  occupation: idSchema.optional(),
  residence: z
    .object({
      /** Default: the followed club's city ("fuori sede" if different). */
      city: z.string().trim().min(1).max(40).optional(),
      neighbourhood: z.string().trim().min(1).max(40).nullable().optional(),
    })
    .optional(),
  ideology: ideologySchema.optional(),
  /** Already in a couple when the career starts, with somebody of this gender. Omit = single. */
  partner: z.object({ gender: genderSchema }).optional(),
});
export type ProtagonistSetup = z.infer<typeof protagonistSetupSchema>;

/** Returns an i18n error key, or null if the setup is valid for this data. */
export function validateProtagonistSetup(data: GameData, input: unknown, followedClubId?: string): string | null {
  const parsed = protagonistSetupSchema.safeParse(input ?? {});
  if (!parsed.success) return 'error.career.invalidSetup';
  const setup = parsed.data;
  const cfg = data.balance.career;
  const age = setup.age ?? cfg.protagonist.defaultAge;
  if (age < cfg.protagonist.age.min || age > cfg.protagonist.age.max) return 'error.career.invalidAge';
  const occupation = cfg.occupations[setup.occupation ?? cfg.protagonist.defaultOccupation];
  if (!occupation) return 'error.career.unknownOccupation';
  if (setup.occupation !== undefined && (age < occupation.ageRange.min || age > occupation.ageRange.max))
    return 'error.career.occupationAge';
  if (setup.partner && age < cfg.partner.minAge) return 'error.career.partnerAge';
  const neighbourhood = setup.residence?.neighbourhood;
  if (neighbourhood) {
    const city = setup.residence?.city ?? clubDef(data, followedClubId ?? defaultFollowedClubId(data)).city;
    const known = neighbourhoodsOf(data.world.neighbourhoods, data.world.clubs.clubs, city);
    if (!known?.options.includes(neighbourhood)) return 'error.career.neighbourhood';
  }
  return null;
}

export function peopleRng(seed: number): Rng {
  return Rng.fromSeed((seed ^ PEOPLE_SALT) >>> 0);
}

/**
 * Fills world.members, groups, relations, factions, fanbases and protagonistId.
 * Needs world.followedClubId.
 */
export function generatePeopleWorld(world: World, data: GameData, setup: ProtagonistSetup = {}): void {
  const rng = peopleRng(world.seed);
  world.members = {};
  world.groups = {};
  world.relations = {};
  world.factions = {};
  world.fanbases = {};
  const groupIds = generateFollowedCurva(world, data, rng);
  generateAggregateFanbases(world, data, rng);
  const clubId = world.followedClubId;
  const fanbase = world.fanbases[clubId];
  if (fanbase) {
    fanbase.hegemonGroupId = computeHegemon(world, data, clubId);
    refreshFanbaseAggregate(world, clubId);
  }
  const affiliatedId = fanbase?.hegemonGroupId ?? groupIds[0];
  const group = affiliatedId ? world.groups[affiliatedId] : undefined;
  if (!group) throw new Error('generatePeopleWorld: the followed curva has no group');
  const p = generateProtagonist(world, data, rng, setup, group.id);
  const { startingRelation } = data.balance.members;
  for (const id of group.memberIds) {
    setRelation(world, p.id, id, Math.round(normal(rng, startingRelation.mean, startingRelation.stdev)));
  }
}

function generateProtagonist(
  world: World,
  data: GameData,
  rng: Rng,
  setup: ProtagonistSetup,
  groupId: string,
): Protagonist {
  const cfg = data.balance.career;
  const pcfg = cfg.protagonist;
  const gender: Gender = setup.gender ?? 'm';
  const generated = generatePersonName(data, rng, gender);
  const occupationId = setup.occupation ?? pcfg.defaultOccupation;
  const occupation = cfg.occupations[occupationId];
  if (!occupation) throw new Error(`Unknown occupation ${occupationId}`);
  const salary = Math.round(rng.int(occupation.salary.min, occupation.salary.max) / 10) * 10;
  const city = setup.residence?.city ?? clubDef(data, world.followedClubId).city;

  const p: Protagonist = {
    id: newId(world, 'mem'),
    firstName: setup.firstName ?? generated.firstName,
    lastName: setup.lastName ?? generated.lastName,
    gender,
    age: Math.round(clamp(setup.age ?? pcfg.defaultAge, pcfg.age.min, pcfg.age.max)),
    residence: { city, neighbourhood: setup.residence?.neighbourhood ?? null },
    attributes: generateAttributes(rng, pcfg.attributes.mean, pcfg.attributes.stdev),
    hidden: generateHidden(rng, pcfg.hidden.mean, pcfg.hidden.stdev),
    progress: {},
    status: {
      respect: pcfg.startingRespect,
      morale: pcfg.startingMorale,
      availability: 100,
      heat: 0,
      condition: pcfg.startingCondition,
      injuryUntil: null,
      daspo: null,
      attachment: 0,
    },
    groupId: null,
    roles: [ROLE.occasionalFan],
    joinedOn: null,
    yearsInGroup: 0,
    attendance: { home: 0, away: 0, career: 0, season: { home: 0, away: 0 } },
    factionId: null,
    ideology: { ...(setup.ideology ?? pcfg.defaultIdeology) },
    ideologyDrift: 0,
    life: { married: false, children: 0, workAway: false, illUntil: null },
    historic: false,
    leftOn: null,
    job: { kind: occupationId, monthlySalary: salary, standing: occupation.startingStanding, absences: 0 },
    personalMoney: pcfg.startingMoney,
    purse: newPurse(),
    personalLife: {
      partner: 'none',
      person: null,
      since: null,
      partnerSatisfaction: pcfg.personalLife.partnerSatisfaction,
      familyPressure: pcfg.personalLife.familyPressure,
      children: 0,
    },
    legalRecord: [],
    knowledge: {},
    career: {
      startedOn: world.date,
      affiliatedGroupId: groupId,
      seasonTicketSeason: null,
      standPosition: cfg.defaultStandPosition,
      matchPlan: {},
      paidAhead: {},
      curvaMatchesSeason: 0,
      hubVisits: { season: 0, career: 0, lastOn: null },
      applications: [],
      rejections: {},
      roleHistory: [{ roleId: ROLE.occasionalFan, from: world.date, to: null }],
      tasks: [],
      taskHistory: [],
      taskStats: { completed: 0, failed: 0 },
      taskLastAssigned: {},
      lastMatch: null,
      proposals: [],
      splitOffer: null,
      votes: [],
      motion: null,
      motions: [],
    },
  };
  p.status.availability = generalAvailability(data, p);
  p.status.attachment = initialAttachment(data, p.attributes.loyalty);
  if (setup.partner) {
    const { partnerSatisfaction } = p.personalLife;
    const since = addDays(world.date, -cfg.partner.togetherDays);
    Object.assign(p.personalLife, coupleOf(meetPerson(world, data, setup.partner.gender), since, partnerSatisfaction));
  }
  world.members[p.id] = p;
  world.protagonistId = p.id;
  return p;
}

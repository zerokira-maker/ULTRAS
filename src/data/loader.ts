import type { z } from 'zod';
import { balanceSchema, type Balance } from './schemas/balance';
import { cupSize } from './schemas/footballBalance';
import { groupsFileSchema, rolesFileSchema, type GroupsFile, type RolesFile } from './schemas/content';
import {
  bannerFilterFileSchema,
  chantsFileSchema,
  choreographiesFileSchema,
  type BannerFilterFile,
  type ChantsFile,
  type ChoreographiesFile,
} from './schemas/matchday';
import { EQUIPMENT } from './schemas/equipmentBalance';
import { petsFileSchema, type PetsFile } from './schemas/pets';
import { eventsFileSchema, type EventDef } from './schemas/events';
import { goalsFileSchema, type GoalDef } from './schemas/goals';
import { rivalriesFileSchema, type RivalriesFile } from './schemas/rivalsBalance';
import { outletsFileSchema, type OutletsFile } from './schemas/mediaBalance';
import { ventureIssues, ventureSchema, type VentureDef } from './schemas/ventures';
import { tasksFileSchema, type TaskDef } from './schemas/tasks';
import { buildTextCatalog, type TextCatalog } from './textCatalog';
import { validateContentRefs } from './contentRefs';
import {
  clubsFileSchema,
  leaguesFileSchema,
  namesFileSchema,
  neighbourhoodsFileSchema,
  type ClubsFile,
  type LeaguesFile,
  type NamePool,
  type NeighbourhoodsFile,
} from './schemas/world';

/**
 * Validated static game data, built once at startup (in the worker) and passed
 * to the engine. The engine never imports JSON directly: tests can inject data.
 */
export interface GameData {
  balance: Balance;
  world: {
    leagues: LeaguesFile;
    clubs: ClubsFile;
    groups: GroupsFile;
    rivalries: RivalriesFile;
    neighbourhoods: NeighbourhoodsFile;
    outlets: OutletsFile;
  };
  names: {
    it: NamePool[];
    foreign: NamePool[];
  };
  content: {
    roles: RolesFile;
    chants: ChantsFile;
    choreographies: ChoreographiesFile;
    bannerFilter: BannerFilterFile;
    pets: PetsFile;
  };
  /** All events of src/data/events/*.json, in file then array order. */
  events: EventDef[];
  /** All tasks of src/data/tasks/*.json. */
  tasks: TaskDef[];
  /** All goals of src/data/goals/*.json. */
  goals: GoalDef[];
  /** Stories of «Imprese», src/data/ventures/*.json, in their order. */
  ventures: VentureDef[];
  /** Variant counts and known keys of the source language (src/data/textCatalog.ts). */
  text: TextCatalog;
}

/** Unvalidated input, one entry per JSON file. */
export interface RawGameData {
  balance: Record<keyof Balance, unknown>;
  world: Record<keyof GameData['world'], unknown>;
  names: Record<keyof GameData['names'], unknown>;
  content: Record<keyof GameData['content'], unknown>;
  /** File path -> parsed JSON (one entry per file, any number of files). */
  events: Record<string, unknown>;
  tasks: Record<string, unknown>;
  goals: Record<string, unknown>;
  ventures?: Record<string, unknown>;
  /** Source-language i18n tree (it.json). */
  text: { it: unknown };
}

export class DataValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Invalid game data:\n${issues.join('\n')}`);
    this.name = 'DataValidationError';
  }
}

function check<S extends z.ZodType>(file: string, schema: S, value: unknown, issues: string[]): z.infer<S> {
  const res = schema.safeParse(value);
  if (!res.success) {
    for (const issue of res.error.issues) {
      issues.push(`${file}: ${issue.path.join('.') || '(root)'}: ${issue.message}`);
    }
  }
  return res.data as z.infer<S>;
}

/** Checks that span several files. Runs only when every file parsed. */
function crossValidate(data: GameData, issues: string[]): void {
  const { leagues } = data.world.leagues;
  const { clubs } = data.world.clubs;
  const football = data.balance.football;

  // Clubs per league / pool match the league sizes.
  const leagueOfId = new Map<string, string>();
  for (const l of leagues) {
    leagueOfId.set(l.id, l.id);
    for (const p of l.pools) leagueOfId.set(p.id, l.id);
  }
  const perLeague = new Map<string, number>();
  const perPool = new Map<string, number>();
  for (const c of clubs) {
    const leagueId = leagueOfId.get(c.startLeagueId);
    if (!leagueId) {
      issues.push(`world/clubs.json: ${c.id}: unknown startLeagueId ${c.startLeagueId}`);
      continue;
    }
    perLeague.set(leagueId, (perLeague.get(leagueId) ?? 0) + 1);
    if (leagueId !== c.startLeagueId) perPool.set(c.startLeagueId, (perPool.get(c.startLeagueId) ?? 0) + 1);
  }
  for (const l of leagues) {
    const n = perLeague.get(l.id) ?? 0;
    if (n !== l.teamCount) issues.push(`world/clubs.json: ${l.id} has ${n} clubs, expected ${l.teamCount}`);
    // Pool assignment is optional (league id = pools computed by geography); if used, it must be complete.
    const usesPools = l.pools.some((p) => perPool.has(p.id));
    if (usesPools) {
      for (const p of l.pools) {
        const np = perPool.get(p.id) ?? 0;
        if (np !== p.teamCount)
          issues.push(`world/clubs.json: pool ${p.id} has ${np} clubs, expected ${p.teamCount}`);
      }
    }
  }

  // Tier-indexed balance arrays cover every tier.
  const tiers = leagues.length;
  if (football.seasonEvolution.tierTargetStrength.length < tiers) {
    issues.push(`balance/football.json: seasonEvolution.tierTargetStrength needs ${tiers} values`);
  }
  if (data.balance.support.presence.referenceByTier.length < tiers) {
    issues.push(`balance/support.json: presence.referenceByTier needs ${tiers} values`);
  }
  if (football.squad.foreignShareByTier.length < tiers) {
    issues.push(`balance/football.json: squad.foreignShareByTier needs ${tiers} values`);
  }
  for (let t = 1; t <= tiers; t++) {
    if (!football.calendar.leagueWindows.some((w) => w.tiers.includes(t))) {
      issues.push(`balance/football.json: calendar.leagueWindows has no window for tier ${t}`);
    }
  }
  if (cupSize(football.cup) > clubs.length) {
    issues.push(
      `balance/football.json: cup needs ${cupSize(football.cup)} clubs, only ${clubs.length} exist`,
    );
  }

  // Rivalry seed: known clubs, no self pairs, no duplicates.
  const clubIds = new Set(clubs.map((c) => c.id));
  const seen = new Set<string>();
  for (const r of data.world.rivalries.rivalries) {
    for (const id of [r.a, r.b]) if (!clubIds.has(id)) issues.push(`world/rivalries.json: unknown club ${id}`);
    if (r.a === r.b) issues.push(`world/rivalries.json: ${r.a} paired with itself`);
    const key = r.a < r.b ? `${r.a}|${r.b}` : `${r.b}|${r.a}`;
    if (seen.has(key)) issues.push(`world/rivalries.json: duplicate pair ${key}`);
    seen.add(key);
  }
  // Neighbourhoods: lists only for club cities, no duplicates.
  const cities = new Set(clubs.map((c) => c.city));
  for (const [city, list] of Object.entries(data.world.neighbourhoods.cities)) {
    if (!cities.has(city)) issues.push(`world/neighbourhoods.json: ${city} is not a club city`);
    if (new Set(list).size !== list.length) issues.push(`world/neighbourhoods.json: ${city} has duplicates`);
  }
  // Items: starting inventory uses known types.
  for (const s of data.balance.items.startingInventory)
    if (!(s.type in data.balance.items.types)) issues.push(`balance/items.json: unknown startingInventory type ${s.type}`);
  // Equipment: stacks of the group stock.
  for (const type of EQUIPMENT)
    if (!(type in data.balance.items.types)) issues.push(`balance/items.json: missing type ${type} of balance/equipment.json`);
  // Choreographies the groups never pick by themselves: they exist.
  const choreographyIds = new Set(data.content.choreographies.choreographies.map((c) => c.id));
  for (const id of data.balance.economy.spending.choreography.exclude)
    if (!choreographyIds.has(id)) issues.push(`balance/economy.json: spending.choreography.exclude unknown choreography ${id}`);

  // Names: one Italian pool, unique nationality codes.
  const codes = [...data.names.it, ...data.names.foreign].map((p) => p.nationality);
  if (new Set(codes).size !== codes.length) issues.push('names: duplicate nationality code');
  if (!data.names.it.some((p) => p.nationality === 'IT')) issues.push('names/it.json: missing IT pool');
}

/** Validates every file and reports all problems at once. Throws DataValidationError. */
export function loadGameData(raw: RawGameData): GameData {
  const issues: string[] = [];
  const balanceShape = balanceSchema.shape;
  const balance = {
    time: check('balance/time.json', balanceShape.time, raw.balance.time, issues),
    economy: check('balance/economy.json', balanceShape.economy, raw.balance.economy, issues),
    inbox: check('balance/inbox.json', balanceShape.inbox, raw.balance.inbox, issues),
    football: check('balance/football.json', balanceShape.football, raw.balance.football, issues),
    career: check('balance/career.json', balanceShape.career, raw.balance.career, issues),
    members: check('balance/members.json', balanceShape.members, raw.balance.members, issues),
    events: check('balance/events.json', balanceShape.events, raw.balance.events, issues),
    text: check('balance/text.json', balanceShape.text, raw.balance.text, issues),
    ideology: check('balance/ideology.json', balanceShape.ideology, raw.balance.ideology, issues),
    group: check('balance/group.json', balanceShape.group, raw.balance.group, issues),
    support: check('balance/support.json', balanceShape.support, raw.balance.support, issues),
    chronicle: check('balance/chronicle.json', balanceShape.chronicle, raw.balance.chronicle, issues),
    matchday: check('balance/matchday.json', balanceShape.matchday, raw.balance.matchday, issues),
    powers: check('balance/powers.json', balanceShape.powers, raw.balance.powers, issues),
    items: check('balance/items.json', balanceShape.items, raw.balance.items, issues),
    hq: check('balance/hq.json', balanceShape.hq, raw.balance.hq, issues),
    equipment: check('balance/equipment.json', balanceShape.equipment, raw.balance.equipment, issues),
    merch: check('balance/merch.json', balanceShape.merch, raw.balance.merch, issues),
    accounts: check('balance/accounts.json', balanceShape.accounts, raw.balance.accounts, issues),
    purse: check('balance/purse.json', balanceShape.purse, raw.balance.purse, issues),
    honour: check('balance/honour.json', balanceShape.honour, raw.balance.honour, issues),
    ventures: check('balance/ventures.json', balanceShape.ventures, raw.balance.ventures, issues),
    movement: check('balance/movement.json', balanceShape.movement, raw.balance.movement, issues),
    banned: check('balance/banned.json', balanceShape.banned, raw.balance.banned, issues),
    solidarity: check('balance/solidarity.json', balanceShape.solidarity, raw.balance.solidarity, issues),
    dealings: check('balance/dealings.json', balanceShape.dealings, raw.balance.dealings, issues),
    clashes: check('balance/clashes.json', balanceShape.clashes, raw.balance.clashes, issues),
    justice: check('balance/justice.json', balanceShape.justice, raw.balance.justice, issues),
    law: check('balance/law.json', balanceShape.law, raw.balance.law, issues),
    rivals: check('balance/rivals.json', balanceShape.rivals, raw.balance.rivals, issues),
    banners: check('balance/banners.json', balanceShape.banners, raw.balance.banners, issues),
    curva: check('balance/curva.json', balanceShape.curva, raw.balance.curva, issues),
    club: check('balance/club.json', balanceShape.club, raw.balance.club, issues),
    media: check('balance/media.json', balanceShape.media, raw.balance.media, issues),
    trips: check('balance/trips.json', balanceShape.trips, raw.balance.trips, issues),
    politics: check('balance/politics.json', balanceShape.politics, raw.balance.politics, issues),
    goals: check('balance/goals.json', balanceShape.goals, raw.balance.goals, issues),
    weather: check('balance/weather.json', balanceShape.weather, raw.balance.weather, issues),
  } satisfies Balance;
  const groups = check('world/groups.json', groupsFileSchema, raw.world.groups, issues);
  const rivalries = check('world/rivalries.json', rivalriesFileSchema, raw.world.rivalries, issues);
  const roles = check('content/roles.json', rolesFileSchema, raw.content.roles, issues);
  const chants = check('content/chants.json', chantsFileSchema, raw.content.chants, issues);
  const choreographies = check(
    'content/choreographies.json',
    choreographiesFileSchema,
    raw.content.choreographies,
    issues,
  );
  const bannerFilter = check('content/banner-filter.json', bannerFilterFileSchema, raw.content.bannerFilter, issues);
  const pets = check('content/pets.json', petsFileSchema, raw.content.pets, issues);
  const sortedFiles = (files: Record<string, unknown>) => Object.keys(files).sort();
  const events = sortedFiles(raw.events).flatMap(
    (file) => check(file, eventsFileSchema, raw.events[file], issues)?.events ?? [],
  );
  const tasks = sortedFiles(raw.tasks).flatMap(
    (file) => check(file, tasksFileSchema, raw.tasks[file], issues)?.tasks ?? [],
  );
  const goals = sortedFiles(raw.goals).flatMap(
    (file) => check(file, goalsFileSchema, raw.goals[file], issues)?.goals ?? [],
  );
  const ventures = sortedFiles(raw.ventures ?? {}).flatMap((file) => check(file, ventureSchema, raw.ventures?.[file], issues) ?? []);
  const leagues = check('world/leagues.json', leaguesFileSchema, raw.world.leagues, issues);
  const clubs = check('world/clubs.json', clubsFileSchema, raw.world.clubs, issues);
  const outlets = check('world/outlets.json', outletsFileSchema, raw.world.outlets, issues);
  const neighbourhoods = check('world/neighbourhoods.json', neighbourhoodsFileSchema, raw.world.neighbourhoods, issues);
  const it = check('names/it.json', namesFileSchema, raw.names.it, issues);
  const foreign = check('names/foreign.json', namesFileSchema, raw.names.foreign, issues);
  if (issues.length > 0) throw new DataValidationError(issues);
  const data: GameData = {
    balance,
    world: { leagues, clubs, groups, rivalries, neighbourhoods, outlets },
    names: { it, foreign },
    content: { roles, chants, choreographies, bannerFilter, pets },
    events,
    tasks,
    goals,
    ventures: ventures.sort((a, b) => a.order - b.order),
    text: buildTextCatalog(raw.text.it),
  };
  crossValidate(data, issues);
  for (const v of data.ventures) issues.push(...ventureIssues(v).map((i) => `ventures/${v.id}.json: ${i}`));
  validateContentRefs(data, issues);
  if (issues.length > 0) throw new DataValidationError(issues);
  return data;
}

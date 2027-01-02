import timeBalance from './balance/time.json';
import economyBalance from './balance/economy.json';
import inboxBalance from './balance/inbox.json';
import footballBalance from './balance/football.json';
import careerBalance from './balance/career.json';
import membersBalance from './balance/members.json';
import eventsBalance from './balance/events.json';
import textBalance from './balance/text.json';
import ideologyBalance from './balance/ideology.json';
import groupBalance from './balance/group.json';
import supportBalance from './balance/support.json';
import chronicleBalance from './balance/chronicle.json';
import matchdayBalance from './balance/matchday.json';
import powersBalance from './balance/powers.json';
import itemsBalance from './balance/items.json';
import hqBalance from './balance/hq.json';
import equipmentBalance from './balance/equipment.json';
import accountsBalance from './balance/accounts.json';
import politicsBalance from './balance/politics.json';
import goalsBalance from './balance/goals.json';
import purseBalance from './balance/purse.json';
import honourBalance from './balance/honour.json';
import venturesBalance from './balance/ventures.json';
import movementBalance from './balance/movement.json';
import bannedBalance from './balance/banned.json';
import solidarityBalance from './balance/solidarity.json';
import dealingsBalance from './balance/dealings.json';
import merchBalance from './balance/merch.json';
import clashesBalance from './balance/clashes.json';
import justiceBalance from './balance/justice.json';
import lawBalance from './balance/law.json';
import rivalsBalance from './balance/rivals.json';
import bannersBalance from './balance/banners.json';
import curvaBalance from './balance/curva.json';
import clubBalance from './balance/club.json';
import mediaBalance from './balance/media.json';
import tripsBalance from './balance/trips.json';
import weatherBalance from './balance/weather.json';
import rivalries from './world/rivalries.json';
import chants from './content/chants.json';
import choreographies from './content/choreographies.json';
import bannerFilter from './content/banner-filter.json';
import pets from './content/pets.json';
import groups from './world/groups.json';
import roles from './content/roles.json';
import { VENTURE_TEXTS } from '@/i18n/ventures';
import textIt from '@/i18n/it.json';
import leagues from './world/leagues.json';
import clubs from './world/clubs.json';
import neighbourhoods from './world/neighbourhoods.json';
import outlets from './world/outlets.json';
import namesIt from './names/it.json';
import namesForeign from './names/foreign.json';
import { loadGameData, type GameData, type RawGameData } from './loader';

/** Content folders: every JSON file is picked up automatically (no code needed to add one). */
const eventFiles = import.meta.glob('./events/*.json', { eager: true, import: 'default' });
const taskFiles = import.meta.glob('./tasks/*.json', { eager: true, import: 'default' });
const ventureFiles = import.meta.glob('./ventures/*.json', { eager: true, import: 'default' });
const goalFiles = import.meta.glob('./goals/*.json', { eager: true, import: 'default' });

/** Every JSON data file, unvalidated. Add new single files here (and in loader.ts). */
export const rawGameData: RawGameData = {
  balance: {
    time: timeBalance,
    economy: economyBalance,
    inbox: inboxBalance,
    football: footballBalance,
    career: careerBalance,
    members: membersBalance,
    events: eventsBalance,
    text: textBalance,
    ideology: ideologyBalance,
    group: groupBalance,
    support: supportBalance,
    chronicle: chronicleBalance,
    matchday: matchdayBalance,
    powers: powersBalance,
    items: itemsBalance,
    hq: hqBalance,
    equipment: equipmentBalance,
    merch: merchBalance,
    accounts: accountsBalance,
    purse: purseBalance,
    honour: honourBalance,
    movement: movementBalance,
    ventures: venturesBalance,
    banned: bannedBalance,
    solidarity: solidarityBalance,
    dealings: dealingsBalance,
    clashes: clashesBalance,
    justice: justiceBalance,
    law: lawBalance,
    rivals: rivalsBalance,
    banners: bannersBalance,
    curva: curvaBalance,
    club: clubBalance,
    media: mediaBalance,
    trips: tripsBalance,
    politics: politicsBalance,
    goals: goalsBalance,
    weather: weatherBalance,
  },
  world: {
    leagues,
    clubs,
    groups,
    rivalries,
    neighbourhoods,
    outlets,
  },
  names: {
    it: namesIt,
    foreign: namesForeign,
  },
  content: {
    roles,
    chants,
    choreographies,
    bannerFilter,
    pets,
  },
  events: eventFiles,
  tasks: taskFiles,
  goals: goalFiles,
  ventures: ventureFiles,
  text: { it: { ...textIt, ...VENTURE_TEXTS.it } },
};

let cached: GameData | null = null;

/** Validated data, loaded lazily once. Throws DataValidationError on bad data. */
export function getGameData(): GameData {
  cached ??= loadGameData(rawGameData);
  return cached;
}

export type { GameData } from './loader';

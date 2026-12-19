import timeBalance from './balance/time.json';
import economyBalance from './balance/economy.json';
import inboxBalance from './balance/inbox.json';
import footballBalance from './balance/football.json';
import leagues from './world/leagues.json';
import clubs from './world/clubs.json';
import namesIt from './names/it.json';
import namesForeign from './names/foreign.json';
import { loadGameData, type GameData, type RawGameData } from './loader';

/** Every JSON data file, unvalidated. Add new files here (and in loader.ts). */
export const rawGameData: RawGameData = {
  balance: {
    time: timeBalance,
    economy: economyBalance,
    inbox: inboxBalance,
    football: footballBalance,
  },
  world: {
    leagues,
    clubs,
  },
  names: {
    it: namesIt,
    foreign: namesForeign,
  },
};

let cached: GameData | null = null;

/** Validated data, loaded lazily once. Throws DataValidationError on bad data. */
export function getGameData(): GameData {
  cached ??= loadGameData(rawGameData);
  return cached;
}

export type { GameData } from './loader';

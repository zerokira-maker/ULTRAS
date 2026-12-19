import type { z } from 'zod';
import { balanceSchema, type Balance } from './schemas/balance';
import { leaguesFileSchema, type LeaguesFile } from './schemas/world';

/**
 * Validated static game data, built once at startup (in the worker) and passed
 * to the engine. The engine never imports JSON directly: tests can inject data.
 */
export interface GameData {
  balance: Balance;
  world: {
    leagues: LeaguesFile;
  };
}

/** Unvalidated input, one entry per JSON file. */
export interface RawGameData {
  balance: Record<keyof Balance, unknown>;
  world: Record<keyof GameData['world'], unknown>;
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

/** Validates every file and reports all problems at once. Throws DataValidationError. */
export function loadGameData(raw: RawGameData): GameData {
  const issues: string[] = [];
  const balanceShape = balanceSchema.shape;
  const balance = {
    time: check('balance/time.json', balanceShape.time, raw.balance.time, issues),
    economy: check('balance/economy.json', balanceShape.economy, raw.balance.economy, issues),
    inbox: check('balance/inbox.json', balanceShape.inbox, raw.balance.inbox, issues),
  } satisfies Balance;
  const leagues = check('world/leagues.json', leaguesFileSchema, raw.world.leagues, issues);
  if (issues.length > 0) throw new DataValidationError(issues);
  return { balance, world: { leagues } };
}

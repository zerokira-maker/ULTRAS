/**
 * Template texts (sez. 26.1), simulation side. The simulation stores only
 * i18n keys + params; the UI renders them with i18next: t(key, params).
 *
 * - VARIANTS: a key may be a variant group in it.json ({ "v1": ..., "v2": ... }).
 *   resolveText() picks one with the engine RNG, avoiding the last N picks
 *   (balance text.antiRepetitionMemory, memory in world.textMemory), and returns
 *   the full key (variant 2 of K is K.v2). Plain keys are returned unchanged (no RNG draw).
 * - VARIABLES: params hold proper nouns and numbers ({member}, {club}, {minute}).
 *   Content references are ids rendered by nesting: "$t(role.{roleId}.name)".
 * - GENDER: params.context = 'm' | 'f' selects key_f (i18next context) for the subject;
 *   other people use "{friend_g, gender(m: ...; f: ...)}" with params.friend_g
 *   (formatter registered in src/i18n/index.ts). personParams() builds both.
 * - NUMBER: params.count selects key_one / key_other (i18next plurals).
 */
import type { Rng } from './rng';
import type { TextParams, World } from './world';
import type { GameData } from '@/data/loader';
import type { Gender } from '@/data/schemas/people';

/** Follows the name of the protagonist in the params of a text where somebody else has the same one: params.alias, src/i18n/index.ts. Never shown. */
export const OWN_NAME = '\u2060';

export interface TextContext {
  world: World;
  data: GameData;
  rng: Rng;
}

/** Returns the key to store: a picked variant for variant groups, `key` otherwise. */
export function resolveText(ctx: TextContext, key: string): string {
  const count = ctx.data.text.variants[key] ?? 0;
  if (count <= 1) return count === 1 ? `${key}.v1` : key;
  const memorySize = Math.min(ctx.data.balance.text.antiRepetitionMemory, count - 1);
  const recent = ctx.world.textMemory[key] ?? [];
  const blocked = new Set(recent.slice(-memorySize));
  const options: number[] = [];
  for (let i = 1; i <= count; i++) if (!blocked.has(i)) options.push(i);
  const picked = ctx.rng.pick(options);
  if (memorySize > 0) ctx.world.textMemory[key] = [...recent, picked].slice(-memorySize);
  return `${key}.v${picked}`;
}

/** Text params for a person: {name} and {name_g}. */
export function personParams(name: string, fullName: string, gender: Gender): TextParams {
  return { [name]: fullName, [`${name}_g`]: gender };
}

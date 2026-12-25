/** Shared by the tests of trials, lawyers and informers (M7, block 7): roles, dates and luck under control. */
import { expect } from 'vitest';
import { addDays, weekday } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { TrialCharge } from '@/data/schemas/justiceBalance';
import { paramsOfKeys } from '@/data/textCatalog';
import { missingParams } from '@/sim/events/context';
import type { Group } from '@/sim/group/types';
import { lawSystem } from '@/sim/law/system';
import { openTrial } from '@/sim/law/trials';
import type { Trial } from '@/sim/law/types';
import type { Member } from '@/sim/members/types';
import { US } from './clubHelpers';
import { dataWith, realData, testContext, type TestContext } from './helpers';

const MSG = ['lawMsg', ''].join('.');
const NEWS = ['news', 'law', ''].join('.');

/** Luck of a trial: the lot of the draw decides nothing, only these chances (0 or 1) do. */
export interface Fate {
  dismissed?: boolean;
  guilty?: boolean;
  convicted?: boolean;
}

/** Real data with the chances at 0 or 1; no informer is born and nobody searches homes, unless a test wants it. */
export function justiceData(fate: Fate = {}, mutate: (d: GameData) => void = () => undefined): GameData {
  return dataWith((d) => {
    const { trials, informer, homeSearch } = d.balance.justice;
    trials.min = 0;
    trials.max = 1;
    const sure = (yes: boolean | undefined) => (yes ? 1 : 0);
    if (fate.dismissed !== undefined)
      for (const c of ['stop', 'arrest', 'search'] as const) trials.dismissal[c] = sure(fate.dismissed) * 50 - 25;
    if (fate.guilty !== undefined) trials.guilt = { base: sure(fate.guilty) * 50 - 25, perGravity: 0 };
    if (fate.convicted !== undefined) trials.conviction = { base: sure(fate.convicted), perGravity: 0 };
    informer.monthlyChance = 0;
    homeSearch.weekly = 0;
    homeSearch.weeklyCase = 0;
    mutate(d);
  });
}

export const setup = (data: GameData, seed = 7): TestContext => {
  const ctx = testContext(data, seed, { followedClubId: US });
  lawSystem.init?.(ctx);
  return ctx;
};

/** Members with no role that decides anything, not the protagonist. */
export function plainMembers(ctx: TestContext, group: Group): Member[] {
  return group.memberIds
    .map((id) => ctx.world.members[id]!)
    .filter((m) => m.id !== ctx.world.protagonistId && m.roles.every((r) => r === 'card-holder' || r === 'active-member'));
}

export function accuse(ctx: TestContext, m: Member, charge: TrialCharge = 'arrest'): Trial {
  const trial = openTrial(ctx, m.id, charge);
  if (!trial) throw new Error('no trial opened');
  return trial;
}

export const later = (ctx: TestContext, n: number): void => ctx.setDate(addDays(ctx.world.date, n));

/** The day the next decision of a trial is taken. */
export function onItsDay(ctx: TestContext, trial: Trial): void {
  ctx.setDate(trial.nextOn);
  lawSystem.onDayStart!(ctx);
}

export const isWorkingDay = (date: string): boolean => weekday(date) !== 0 && weekday(date) !== 6;

const { text } = realData();

/** Every text of justice written so far exists and has its params. */
export function checkTexts({ world }: { world: Readonly<World> }): void {
  const written = [
    ...world.inbox.filter((m) => m.titleKey.startsWith(MSG)),
    ...world.news.filter((n) => n.titleKey.startsWith(NEWS)),
  ];
  for (const { titleKey, bodyKey, params } of written)
    for (const key of [titleKey, bodyKey]) {
      expect(text.known[key], key).toBe(1);
      expect(missingParams(paramsOfKeys(text, [key]), params as never), key).toEqual([]);
    }
}

const strip = (key: string, ns: string): string => key.slice(ns.length).replace(/\.title(\.v\d+)?$/, '');

/** Names of the messages on justice received, oldest first. */
export function told(ctx: { world: Readonly<World> }): string[] {
  checkTexts(ctx);
  return ctx.world.inbox.filter((m) => m.titleKey.startsWith(MSG)).map((m) => strip(m.titleKey, MSG));
}

export function printed(ctx: { world: Readonly<World> }): string[] {
  checkTexts(ctx);
  return ctx.world.news.filter((n) => n.titleKey.startsWith(NEWS)).map((n) => strip(n.titleKey, NEWS));
}

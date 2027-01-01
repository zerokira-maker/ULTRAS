/** Stolen pezze: who burns them, how a group ends, the new start, thefts among the others, what is told. */
import { describe, expect, it } from 'vitest';
import { executeCommand } from '@/core/commands';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { burnTrophy, npcBurns, setFire } from '@/sim/banners/burn';
import { allThefts, bannersState, isHostage, recordTheft, trophiesOf } from '@/sim/banners/store';
import { bannersSystem } from '@/sim/banners/system';
import { rebirths, thefts } from '@/sim/banners/thefts';
import { tellBorn, tellIncidents, tellMerged } from '@/sim/banners/tell';
import type { BannerTheft } from '@/sim/banners/types';
import { getBanners, getRestart } from '@/sim/banners/views';
import { npcBurnChance, protagonistDecidesBanners } from '@/sim/banners/who';
import { openClash } from '@/sim/clashes/open';
import { liveAggregate } from '@/sim/curva/aggregate';
import { usedNames } from '@/sim/curva/generate';
import { curvaGroups, followedGroups } from '@/sim/curva/queries';
import { allTables } from '@/sim/football/state';
import { protagonistGroupId } from '@/sim/group/queries';
import { assignRole } from '@/sim/career/roles';
import type { Group } from '@/sim/group/types';
import { getNewsFeed } from '@/sim/media/views';
import { getProtagonist } from '@/sim/members/people';
import { pairKey } from '@/sim/members/relations';
import { changeRivalry, getRivalry } from '@/sim/rivals/relations';
import { dataWith, realData, testContext, type TestContext } from './helpers';

const us = (ctx: TestContext): string => ctx.world.followedClubId;
const ourGroupOf = (ctx: TestContext): Group => ctx.world.groups[protagonistGroupId(ctx.world)!]!;
const others = (ctx: TestContext): string[] => Object.keys(ctx.world.clubs).filter((id) => id !== us(ctx) && curvaGroups(ctx.world, id).length > 1);

/** He is in the group, with these roles on top of the card. */
function join(ctx: TestContext, ...roles: string[]): Group {
  const g = ourGroupOf(ctx);
  const p = getProtagonist(ctx.world);
  for (const r of [ROLE.cardHolder, ...roles]) assignRole(ctx.world, ctx.data, p.id, r, g.id);
  return g;
}

/** A pezza of another fanbase in the hands of `by`. */
function trophy(ctx: TestContext, by: Group, clubId = others(ctx)[0]!): BannerTheft {
  const victim = ctx.world.fanbases[clubId]!.aggregateGroups[0]!;
  victim.bannerHeld = false;
  const theft = recordTheft(ctx.world, ctx.data, {
    byClubId: by.clubId, byGroupId: by.id, byName: by.name, fromClubId: clubId, fromGroupId: victim.id, fromName: victim.name, burnedOn: null,
  });
  by.capturedBanners.push({ fromClubId: clubId, fromGroupId: victim.id, groupName: victim.name, capturedOn: ctx.world.date });
  return theft;
}

/** Ours is taken and burned, and the day ends. */
function fall(ctx: TestContext, group: Group): void {
  const by = others(ctx)[0]!;
  const thief = curvaGroups(ctx.world, by)[0]!;
  group.historicBanner = { state: 'lost', holder: { clubId: by, groupId: thief.id, groupName: thief.name }, since: ctx.world.date };
  setFire(ctx, recordTheft(ctx.world, ctx.data, {
    byClubId: by, byGroupId: thief.id, byName: thief.name, fromClubId: group.clubId, fromGroupId: group.id, fromName: group.name, burnedOn: null,
  }));
  bannersSystem.onDayEnd!(ctx);
}

const fight = (mutate: (d: GameData) => void): GameData =>
  dataWith((d) => {
    for (const p of Object.values(d.balance.clashes.places)) p.police = 0;
    d.balance.clashes.police.escort = 0;
    d.balance.clashes.police.heatWeight = 0;
    mutate(d);
  });

describe('a pezza taken in a clash', () => {
  const win = fight((d) => {
    d.balance.clashes.resolution.bands = { decisiveWin: -50, win: -51, draw: -52, defeat: -53 };
    d.balance.clashes.outcomes.decisiveWin.pezzaCapture = 1;
  });

  it('stays with the group of the protagonist, and the robbed group lives on', () => {
    const ctx = testContext(win, 5);
    const g = join(ctx);
    const opp = others(ctx)[0]!;
    const before = curvaGroups(ctx.world, opp).map((x) => x.id);
    openClash(ctx, { place: 'march', opponentClubId: opp, protagonistPresent: false, pezzaPresent: false });
    expect(ctx.world.clashes.history.at(-1)!.pezzaTaken).toBe(true);
    const [t] = trophiesOf(ctx.world, g.id);
    expect(t).toMatchObject({ fromClubId: opp, burnedOn: null });
    expect(isHostage(ctx.world, t!.fromGroupId)).toBe(true);
    expect(curvaGroups(ctx.world, opp).map((x) => x.id).sort()).toEqual([...before].sort());
  });

  it('a curva left without groups has nobody to clash with', () => {
    const ctx = testContext(win, 5);
    join(ctx);
    const opp = others(ctx)[0]!;
    ctx.world.fanbases[opp]!.aggregateGroups = [];
    expect(openClash(ctx, { place: 'march', opponentClubId: opp, protagonistPresent: false, pezzaPresent: false }).ok).toBe(false);
  });
});

describe('who burns a trophy', () => {
  it('only a level 5 role: with it nobody else decides, without it the command is refused', () => {
    const data = dataWith((d) => {
      d.balance.banners.npcBurn.min = 1;
      d.balance.banners.npcBurn.max = 1;
    });
    const ctx = testContext(data, 7);
    const g = join(ctx, ROLE.cardHolder);
    const t = trophy(ctx, g);
    expect(protagonistDecidesBanners(ctx.world, data)).toBe(false);
    expect(executeCommand(ctx, { type: 'burnBanner', theftId: t.id })).toMatchObject({ ok: false, errorKey: 'error.banners.role' });
    expect(getBanners(ctx.world, data)).toMatchObject({ canBurn: false });
    expect(getBanners(ctx.world, data).deciders.length).toBeGreaterThan(0);

    assignRole(ctx.world, data, ctx.world.protagonistId, 'curva-spokesperson', g.id);
    npcBurns(ctx);
    expect(t.burnedOn).toBeNull();
    expect(getBanners(ctx.world, data)).toMatchObject({ canBurn: true, deciders: [] });
    expect(executeCommand(ctx, { type: 'burnBanner', theftId: t.id })).toEqual({ ok: true });
    expect(t.burnedOn).toBe(ctx.world.date);
    expect(executeCommand(ctx, { type: 'burnBanner', theftId: t.id })).toMatchObject({ ok: false, errorKey: 'error.banners.burned' });
  });

  it('the level 5 people of the group do it at the end of a month, and he is told', () => {
    const data = dataWith((d) => {
      d.balance.banners.npcBurn.min = 1;
      d.balance.banners.npcBurn.max = 1;
    });
    const ctx = testContext(data, 7);
    const t = trophy(ctx, join(ctx));
    npcBurns(ctx);
    expect(t.burnedOn).toBe(ctx.world.date);
    expect(ctx.world.inbox.at(-1)).toMatchObject({ titleKey: 'bannerMsg.burnedByOurs.title', important: true });
  });

  it('a hot head burns sooner than a calm one', () => {
    const ctx = testContext(realData(), 7);
    const m = Object.values(ctx.world.members)[0]!;
    const as = (v: number, w: number) => ({ ...m, attributes: { ...m.attributes, aggression: v, temperament: v, composure: w, discipline: w } });
    expect(npcBurnChance(ctx.data, [as(18, 4)])).toBeGreaterThan(npcBurnChance(ctx.data, [as(4, 18)]));
    expect(npcBurnChance(ctx.data, [])).toBe(0);
  });
});

describe('what a fire does', () => {
  it('the group is gone from its curva for good, the two fanbases and the twins remember', () => {
    const ctx = testContext(realData(), 9);
    const g = join(ctx, 'group-leader');
    const [opp, twin] = others(ctx) as [string, string];
    const t = trophy(ctx, g, opp);
    changeRivalry(ctx.world, ctx.data, opp, twin, 'pact', 20);
    expect(getRivalry(ctx.world, ctx.data, opp, twin).type).toBe('twinned');
    const value = (x: string): number => getRivalry(ctx.world, ctx.data, us(ctx), x).value;
    const was = [value(opp), value(twin)];
    const people = ctx.world.fanbases[opp]!.aggregate.numbers;
    burnTrophy(ctx, t, null);
    const fb = ctx.world.fanbases[opp]!;
    expect(fb.aggregateGroups.some((x) => x.id === t.fromGroupId)).toBe(false);
    expect(fb.hegemonGroupId).not.toBe(t.fromGroupId);
    expect(fb.aggregate.numbers).toBeLessThan(people);
    expect(value(opp)).toBeLessThan(was[0]!);
    expect(value(twin)).toBeLessThan(was[1]!);
    expect(usedNames(ctx.world, opp).has(t.fromName)).toBe(true);
    expect(g.capturedBanners[0]!.burnedOn).toBe(ctx.world.date);
    expect(ctx.world.news.at(-1)!.titleKey).toContain('news.banners.trophy-ended');
  });

  it('a group whose pezza hangs elsewhere does not vanish into another one', () => {
    const data = dataWith((d) => {
      d.balance.curva.aggregate.minSize = 1e6;
      d.balance.curva.aggregate.minGroups = 0;
      d.balance.curva.aggregate.birthChance = 0;
    });
    const ctx = testContext(data, 9);
    const t = trophy(ctx, join(ctx));
    const groups = ctx.world.fanbases[t.fromClubId]!.aggregateGroups;
    groups.find((x) => x.id === t.fromGroupId)!.size = 1;
    for (let i = 0; i < 20; i++) {
      for (const m of data.balance.curva.aggregate.months) {
        ctx.setDate(`20${40 + i}-${String(m).padStart(2, '0')}-28`);
        liveAggregate(ctx.world, data, t.fromClubId);
      }
    }
    expect(ctx.world.fanbases[t.fromClubId]!.aggregateGroups.map((x) => x.id)).toEqual([t.fromGroupId]);
  });
});

describe('the end of the group of the protagonist', () => {
  it('comes with the end of the day: he is out, can join another one as a card holder', () => {
    const ctx = testContext(realData(), 11);
    const g = join(ctx, 'group-leader');
    const size = followedGroups(ctx.world).length;
    fall(ctx, g);
    const p = getProtagonist(ctx.world);
    expect(g.dissolvedOn).toBe(ctx.world.date);
    expect(p.groupId).toBeNull();
    expect(followedGroups(ctx.world)).toHaveLength(size - 1);
    expect(ctx.world.fanbases[us(ctx)]!.hegemonGroupId).not.toBe(g.id);
    expect(ctx.world.inbox.filter((m) => m.titleKey === 'bannerMsg.ended.title')).toHaveLength(1);
    // One message, not one for every companion.
    expect(ctx.world.inbox.filter((m) => m.titleKey.includes('dissolved') || m.titleKey.includes('.left'))).toHaveLength(0);
    const options = getRestart(ctx.world, ctx.data)!;
    expect(options.groupName).toBe(g.name);
    expect(executeCommand(ctx, { type: 'joinAfterEnd', groupId: g.id })).toMatchObject({ ok: false });
    expect(executeCommand(ctx, { type: 'joinAfterEnd', groupId: options.groups[0]!.id })).toEqual({ ok: true });
    expect(p.groupId).toBe(options.groups[0]!.id);
    expect(p.roles).toEqual([ROLE.cardHolder]);
    expect(getRestart(ctx.world, ctx.data)).toBeNull();
  });

  it('or found his own, with a name that is allowed and new', () => {
    const ctx = testContext(realData(), 11);
    const g = join(ctx);
    fall(ctx, g);
    const found = (name: string) => executeCommand(ctx, { type: 'foundAfterEnd', name });
    expect(found('ab')).toMatchObject({ errorKey: 'error.banners.nameLength' });
    expect(found(g.name.toUpperCase())).toMatchObject({ errorKey: 'error.banners.nameTaken' });
    expect(found('  Vento   del Nord ')).toEqual({ ok: true });
    const p = getProtagonist(ctx.world);
    const mine = ctx.world.groups[p.groupId!]!;
    expect(mine.name).toBe('Vento del Nord');
    expect(p.roles).toContain('group-leader');
    expect(mine.historicBanner.state).toBe('held');
    expect(mine.memberIds.length).toBeGreaterThanOrEqual(ctx.data.balance.banners.restart.minFollowers);
    expect(mine.stats.respect).toBe(ctx.data.balance.banners.restart.respect);
    expect(found('Un altro nome')).toMatchObject({ errorKey: 'error.banners.notNow' });
  });

  it('who only frequented it moves to another one', () => {
    const ctx = testContext(realData(), 11);
    const g = ourGroupOf(ctx);
    fall(ctx, g);
    const p = getProtagonist(ctx.world);
    expect(p.career.affiliatedGroupId).not.toBe(g.id);
    expect(ctx.world.groups[p.career.affiliatedGroupId!]!.dissolvedOn).toBeFalsy();
    expect(getRestart(ctx.world, ctx.data)).toBeNull();
  });
});

describe('games from before the rule', () => {
  it('the pezze already taken are there and can be burned; one already lost ends nothing', () => {
    const ctx = testContext(realData(), 13);
    const g = join(ctx, 'group-leader');
    const opp = others(ctx)[0]!;
    const victim = ctx.world.fanbases[opp]!.aggregateGroups[0]!;
    g.capturedBanners.push({ fromClubId: opp, fromGroupId: victim.id, groupName: victim.name, capturedOn: '2026-03-01' });
    g.historicBanner = { state: 'captured', holder: { clubId: opp, groupId: victim.id, groupName: victim.name }, since: '2026-02-01' };
    expect(ctx.world.banners).toBeUndefined();
    const before = JSON.stringify(ctx.world);
    const [t] = getBanners(ctx.world, ctx.data).trophies;
    expect(allThefts(ctx.world)).toHaveLength(2);
    expect(JSON.stringify(ctx.world)).toBe(before);
    bannersSystem.onDayEnd!(ctx);
    expect(g.dissolvedOn).toBeFalsy();
    expect(executeCommand(ctx, { type: 'burnBanner', theftId: t!.id })).toEqual({ ok: true });
    expect(ctx.world.fanbases[opp]!.aggregateGroups.some((x) => x.id === victim.id)).toBe(false);
    expect(g.dissolvedOn).toBeFalsy();
  });
});

describe('thefts among the others', () => {
  /** A day with a match of two other clubs, and a sure theft between them. */
  function matchDay(ctx: TestContext): { home: string; away: string } {
    for (const table of allTables(ctx.world))
      for (const m of table.rounds[0]!.matches)
        if (m.home !== us(ctx) && m.away !== us(ctx)) {
          m.result = { home: 0, away: 0 } as unknown as typeof m.result;
          ctx.setDate(m.date);
          return { home: m.home, away: m.away };
        }
    throw new Error('no match');
  }
  const sure = (max = 4): GameData =>
    dataWith((d) => {
      const c = d.balance.banners.thefts;
      for (const k of Object.keys(c.chance) as (keyof typeof c.chance)[]) c.chance[k] = 1;
      c.maxPerSeason = max;
      d.balance.banners.rebirth.chance = 1;
    });

  it('burned the same day, the group ends, the news is for everybody; a new group comes later', () => {
    const ctx = testContext(sure(), 15);
    const { home, away } = matchDay(ctx);
    thefts(ctx);
    const t = allThefts(ctx.world).at(-1)!;
    expect([home, away].sort()).toEqual([t.byClubId, t.fromClubId].sort());
    expect(t.burnedOn).toBe(ctx.world.date);
    expect(ctx.world.fanbases[t.fromClubId]!.aggregateGroups.some((g) => g.id === t.fromGroupId)).toBe(false);
    expect(ctx.world.news.some((n) => n.titleKey.includes('news.banners.theft'))).toBe(true);
    const due = bannersState(ctx.world).rebirths[0]!;
    const n = ctx.world.fanbases[t.fromClubId]!.aggregateGroups.length;
    rebirths(ctx);
    expect(ctx.world.fanbases[t.fromClubId]!.aggregateGroups).toHaveLength(n);
    ctx.setDate(due.dueOn);
    rebirths(ctx);
    const born = ctx.world.fanbases[t.fromClubId]!.aggregateGroups;
    expect(born).toHaveLength(n + 1);
    expect(born.at(-1)!.name).not.toBe(t.fromName);
    expect(bannersState(ctx.world).rebirths).toHaveLength(0);
  });

  it('never more than the cap of a season, and never ours', () => {
    const ctx = testContext(sure(1), 15);
    matchDay(ctx);
    thefts(ctx);
    thefts(ctx);
    expect(allThefts(ctx.world)).toHaveLength(1);
    expect(allThefts(ctx.world).some((t) => t.byClubId === us(ctx) || t.fromClubId === us(ctx))).toBe(false);
  });

  it('an emptied curva always gets a new group, soon', () => {
    const ctx = testContext(realData(), 15);
    const from = others(ctx)[0]!;
    const fb = ctx.world.fanbases[from]!;
    fb.aggregateGroups = fb.aggregateGroups.slice(0, 1);
    burnTrophy(ctx, trophy(ctx, join(ctx, 'group-leader'), from), null);
    expect(fb.aggregateGroups).toHaveLength(0);
    expect(fb.hegemonGroupId).toBeNull();
    expect(bannersState(ctx.world).rebirths).toHaveLength(1);
    ctx.setDate(bannersState(ctx.world).rebirths[0]!.dueOn);
    rebirths(ctx);
    expect(fb.aggregateGroups).toHaveLength(1);
    expect(fb.hegemonGroupId).toBe(fb.aggregateGroups[0]!.id);
  });

  it('the history is capped, and ours are never dropped', () => {
    const data = dataWith((d) => {
      d.balance.banners.maxHistory = 10;
    });
    const ctx = testContext(data, 15);
    const mine = trophy(ctx, join(ctx));
    const [a, b] = others(ctx) as [string, string];
    for (let i = 0; i < 30; i++)
      recordTheft(ctx.world, data, { byClubId: a, byGroupId: null, byName: 'A', fromClubId: b, fromGroupId: `x${i}`, fromName: 'B', burnedOn: '2026-09-01' });
    expect(allThefts(ctx.world)).toHaveLength(10);
    expect(allThefts(ctx.world)[0]).toBe(mine);
  });
});

describe('news of the twinned fanbases', () => {
  it('are marked and filtered; pezza and end of a group also reach the inbox without stopping Continue', () => {
    const ctx = testContext(realData(), 17);
    const [twin, stranger] = others(ctx) as [string, string];
    changeRivalry(ctx.world, ctx.data, us(ctx), twin, 'pact', 20);
    expect(getRivalry(ctx.world, ctx.data, us(ctx), twin).type).toBe('twinned');
    ctx.world.news = [];
    const inbox = ctx.world.inbox.length;
    tellBorn(ctx, stranger, 'Nessuno');
    tellMerged(ctx, stranger, 'Nessuno', 'Altri');
    tellIncidents(ctx, [pairKey(stranger, others(ctx)[2]!)]);
    expect(ctx.world.news).toHaveLength(0);
    tellBorn(ctx, twin, 'Nuovi');
    tellIncidents(ctx, [pairKey(twin, stranger)]);
    expect(ctx.world.inbox).toHaveLength(inbox);
    tellMerged(ctx, twin, 'Vecchi', 'Nuovi');
    expect(ctx.world.inbox).toHaveLength(inbox + 1);
    expect(ctx.world.inbox.at(-1)!.important).toBe(false);
    expect(getNewsFeed(ctx.world, ctx.data, 50, true)).toHaveLength(3);
    expect(ctx.interrupts).toHaveLength(0);
  });
});

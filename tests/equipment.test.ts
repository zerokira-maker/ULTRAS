/** Flags, drums and megaphones (M8, block 6): what they give, what goes to a match, wear, purchases, the events about them. */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/core/date';
import type { World } from '@/core/world';
import { SYSTEM_ORDER } from '@/core/systemOrder';
import type { GameData } from '@/data/loader';
import { ROLE } from '@/data/schemas/content';
import { EQUIPMENT, type Equipment } from '@/data/schemas/equipmentBalance';
import { paramsOfKeys } from '@/data/textCatalog';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { createSaveFile } from '@/save/saveFile';
import { assignRole, removeRole } from '@/sim/career/roles';
import { openClash } from '@/sim/clashes/open';
import { followedGroups } from '@/sim/curva/queries';
import { cashOverRent } from '@/sim/economy/spending';
import { missingParams } from '@/sim/events/context';
import { eventDef, fireEvent, prepareEvent, resolveDecision } from '@/sim/events/engine';
import type { Match } from '@/sim/football/types';
import { equipmentNeed, missingEquipment, roomFor, unitsOf } from '@/sim/group/equipment';
import { buyMissing } from '@/sim/group/equipmentEvents';
import { equipmentSystem } from '@/sim/group/equipmentSystem';
import { restock, wearOut } from '@/sim/group/equipmentMoves';
import { getEquipmentView } from '@/sim/group/equipmentViews';
import { addItems, stockOf } from '@/sim/group/inventory';
import { newHq, type Group } from '@/sim/group/types';
import type { Protagonist } from '@/sim/members/types';
import { supportTermsFor, type SupportTerms } from '@/sim/support';
import { equipmentAt, takenTo } from '@/sim/support/brought';
import { panelSetupFor, sealPrematch } from '@/sim/support/matchday';
import { planOf } from '@/sim/support/planBase';
import { supportSystem } from '@/sim/support/system';
import { getMatchdayPlanView } from '@/sim/support/views';
import { as, clubData, engineDays, engineOf, ourMatches, send, setup, US, worldOf } from './clubHelpers';
import { dataWith, realData, type TestContext } from './helpers';

const data = realData();
/** No weather at all: nothing but the match wears the material. */
const dry = (mutate: (d: GameData) => void = () => undefined) =>
  clubData((d) => {
    d.balance.equipment.weatherWear = { rain: 1, heavyRain: 1, wind: 1 };
    mutate(d);
  });
const quiet = dry();
const cfg = quiet.balance.equipment;
const price = (type: Equipment) => cfg.types[type].price;
const error = (key: string) => ({ ok: false, errorKey: `error.equipment.${key}` });

const stockUp = (group: Group, units: Partial<Record<Equipment, number>>): void => {
  group.inventory = group.inventory.filter((i) => !(EQUIPMENT as readonly string[]).includes(i.type));
  for (const type of EQUIPMENT) if (units[type]) addItems(data, group, type, units[type]);
};
/** Our group with this role for the protagonist, this stock and this cash. */
function led(role: string, units: Partial<Record<Equipment, number>>, treasury = 5000, d = quiet): { ctx: TestContext; group: Group } {
  const ctx = setup(d);
  const { group } = as(ctx, role);
  Object.assign(group, { hq: newHq('small'), treasury, inventory: [] });
  stockUp(group, units);
  return { ctx, group };
}
/** Exactly this many members with a role, all of them certain to come and equally good. */
function staff(ctx: TestContext, group: Group, roleId: string, count: number): string[] {
  const { world } = ctx;
  for (const id of [...(group.roles[roleId] ?? [])]) removeRole(world, ctx.data, id, roleId);
  const free = group.memberIds.filter((id) => id !== world.protagonistId && world.members[id]!.roles.length <= 1).slice(0, count);
  for (const id of free) {
    const m = world.members[id]!;
    assignRole(world, ctx.data, id, roleId);
    Object.assign(m.status, { availability: 100, injuryUntil: null, daspo: null });
    Object.assign(m.attributes, { passion: 20, rhythm: 15, flagWaving: 15 });
  }
  expect(group.roles[roleId]).toHaveLength(count);
  return free;
}
const nextHome = (ctx: TestContext): Match => ourMatches(ctx.world, true).find((m) => m.date >= ctx.world.date && !m.result)!;
/** The match is over: the systems that follow it do their part. */
function play(ctx: TestContext, match: Match): void {
  ctx.setDate(match.date);
  sealPrematch(ctx.world, ctx.data, match);
  match.result = { home: 1, away: 1, winnerId: null } as Match['result'];
  supportSystem.init!(ctx);
  ctx.bus.emit('football:matchPlayed', { matchId: match.id } as never);
}
/** Names of the messages about the material; every param their texts use must be there. */
function told({ world }: { world: World }): string[] {
  const list = world.inbox.filter((m) => m.titleKey.startsWith('equipMsg.'));
  for (const m of list) expect(missingParams(paramsOfKeys(data.text, [m.titleKey, m.bodyKey]), m.params), m.bodyKey).toEqual([]);
  return list.map((m) => m.titleKey.split('.')[1]!);
}

describe('what it gives in the stand', () => {
  /** Our group alone in the curva, with this stock: the terms of its next home match. */
  function terms(units: Partial<Record<Equipment, number>>, prepare: (ctx: TestContext, group: Group) => void = () => undefined): SupportTerms {
    const { ctx, group } = led(ROLE.groupLeader, units);
    ctx.world.fanbases[US]!.groupIds = [group.id];
    staff(ctx, group, 'flag-waver', 4);
    staff(ctx, group, 'drummer', 2);
    const match = nextHome(ctx);
    prepare(ctx, group);
    return supportTermsFor(ctx.world, quiet, match, 'home');
  }
  const full = terms({ flag: 4, drum: 2, megaphone: 1 });

  it('flags: no flags, no term; one each is enough; half of them, half of it', () => {
    expect(full.flags).toBeGreaterThan(0);
    expect(terms({ drum: 2, megaphone: 1 }).flags).toBe(0);
    expect(terms({ flag: 20, drum: 2, megaphone: 1 })).toEqual(full);
    expect(terms({ flag: 2, drum: 2, megaphone: 1 }).flags).toBeCloseTo(full.flags / 2, 1);
  });

  it('drums limit the drummers, a megaphone the chant leader: more of them than needed add nothing', () => {
    const noDrums = terms({ flag: 4, megaphone: 1 });
    const oneDrum = terms({ flag: 4, drum: 1, megaphone: 1 });
    expect(noDrums.coordination).toBeLessThan(oneDrum.coordination);
    expect(oneDrum.coordination).toBeLessThan(full.coordination);
    expect(terms({ flag: 4, drum: 9, megaphone: 9 }).coordination).toBe(full.coordination);
    expect(terms({ flag: 4, drum: 2 }).coordination).toBeLessThan(full.coordination);
  });

  it('the bonus of the assigned drummers is not counted twice: it takes a drum each, and no drum gives one by itself', () => {
    const assigned = (drums: number) =>
      terms({ flag: 4, drum: drums, megaphone: 1 }, (ctx, group) => {
        planOf(ctx.world, nextHome(ctx).id).assignments.drummers = [...group.roles.drummer!];
      }).coordination;
    const bonus = (drums: number) => assigned(drums) - terms({ flag: 4, drum: drums, megaphone: 1 }).coordination;
    const max = quiet.balance.matchday.chants.drummerBonus * (15 / 20);
    expect(bonus(2)).toBeCloseTo(max);
    expect(bonus(1)).toBeCloseTo(max / 2);
    expect(bonus(0)).toBe(0);
    expect(bonus(9)).toBeCloseTo(max);
  });

  it('who drums only by the plan plays the drums the others leave: a drum never serves two people', () => {
    const { ctx, group } = led(ROLE.groupLeader, { drum: 2, megaphone: 1 });
    ctx.world.fanbases[US]!.groupIds = [group.id];
    const regulars = staff(ctx, group, 'drummer', 2);
    const match = nextHome(ctx);
    const added = group.memberIds.filter((id) => !regulars.includes(id) && id !== ctx.world.protagonistId).slice(0, 2);
    const plan = planOf(ctx.world, match.id);
    const coordination = () => supportTermsFor(ctx.world, quiet, match, 'home').coordination;
    const alone = coordination();
    plan.assignments.drummers = added;
    expect(equipmentNeed(quiet, group, plan.assignments).drum).toBe(4);
    expect(coordination()).toBeCloseTo(alone);
    stockUp(group, { drum: 3, megaphone: 1 });
    const one = coordination();
    expect(one).toBeGreaterThan(alone);
    stockUp(group, { drum: 4, megaphone: 1 });
    expect(coordination() - alone).toBeCloseTo(2 * (one - alone));
  });

  it('nobody takes more than ten of a type', () => {
    const { ctx, group } = led(ROLE.groupLeader, { flag: 15 });
    const wavers = group.memberIds.slice(0, 12);
    expect(equipmentNeed(quiet, group, { flagWavers: wavers, drummers: [] }).flag).toBe(quiet.balance.items.maxCarried);
    const match = nextHome(ctx);
    planOf(ctx.world, match.id).assignments.flagWavers = wavers;
    expect(equipmentAt(ctx.world, quiet, group, match.id).flag).toBe(quiet.balance.items.maxCarried);
  });

  it('the live panel: flag wavers without flags do not wave, and without any the action is blocked', () => {
    const skill = (flags: number) => {
      const { ctx, group } = led(ROLE.groupLeader, { flag: flags });
      const match = nextHome(ctx);
      ctx.setDate(match.date);
      planOf(ctx.world, match.id).assignments.flagWavers = staff(ctx, group, 'flag-waver', 4);
      sealPrematch(ctx.world, quiet, match);
      return panelSetupFor(ctx.world, quiet, match)!;
    };
    expect(skill(4).flagSkill).toBeGreaterThan(0);
    expect(skill(2).flagSkill).toBeCloseTo(skill(4).flagSkill / 2);
    expect(skill(0)).toMatchObject({ flagSkill: 0, flags: 0 });
  });
});

describe('what goes to a match', () => {
  it('goes by itself, as much as serves, from the hq first; the flag wavers of the plan bring theirs', () => {
    const { ctx, group } = led(ROLE.groupLeader, { flag: 3, drum: 5, megaphone: 3 });
    addItems(quiet, group, 'flag', 5, 'home');
    staff(ctx, group, 'flag-waver', 4);
    staff(ctx, group, 'drummer', 3);
    const match = nextHome(ctx);
    expect(equipmentNeed(quiet, group)).toEqual({ megaphone: 1, drum: 2, flag: 4 });
    expect(takenTo(ctx.world, quiet, group, match.id)).toEqual({ 'megaphone@hq': 1, 'drum@hq': 2, 'flag@hq': 3, 'flag@home': 1 });
    const others = group.memberIds.filter((id) => !group.roles['flag-waver']!.includes(id));
    planOf(ctx.world, match.id).assignments.flagWavers = [group.roles['flag-waver']![0]!, others[0]!];
    expect(equipmentAt(ctx.world, quiet, group, match.id).flag).toBe(5);
  });

  it('he can choose by hand, also to bring nothing, and take it back', () => {
    const { ctx, group } = led(ROLE.groupLeader, { flag: 6, drum: 2, megaphone: 1 });
    addItems(quiet, group, 'flare', 3);
    staff(ctx, group, 'flag-waver', 4);
    const next = nextHome(ctx);
    ctx.setDate(next.date);
    const matchId = next.id;
    const carried = () => getMatchdayPlanView(ctx.world, quiet, matchId).plan;
    const auto = takenTo(ctx.world, quiet, group, matchId);
    // Pyro alone does not touch what goes by itself.
    expect(send(ctx, 'setCarried', { matchId, carried: { 'flare@hq': 2 } })).toEqual({ ok: true });
    expect(carried()).toMatchObject({ equipmentChosen: false, carried: { ...auto, 'flare@hq': 2 } });
    expect(send(ctx, 'setCarried', { matchId, carried: { 'flare@hq': 2, 'flag@hq': 1 } })).toEqual({ ok: true });
    expect(carried()).toMatchObject({ equipmentChosen: true, carried: { 'flare@hq': 2, 'flag@hq': 1 } });
    expect(equipmentAt(ctx.world, quiet, group, matchId)).toEqual({ megaphone: 0, drum: 0, flag: 1 });
    expect(send(ctx, 'setCarried', { matchId, carried: {}, equipmentChosen: true })).toEqual({ ok: true });
    expect(takenTo(ctx.world, quiet, group, matchId)).toEqual({});
    expect(send(ctx, 'setCarried', { matchId, carried: { 'flag@hq': 1 }, equipmentChosen: false })).toEqual({ ok: true });
    expect(carried()).toMatchObject({ equipmentChosen: false, carried: auto });
  });

  it('what was chosen and is gone does not go; after the kick-off what entered counts', () => {
    const { ctx, group } = led(ROLE.groupLeader, { flag: 6, megaphone: 1 });
    const match = nextHome(ctx);
    ctx.setDate(match.date);
    send(ctx, 'setCarried', { matchId: match.id, carried: { 'flag@hq': 5 } });
    stockUp(group, { flag: 2, megaphone: 1 });
    expect(takenTo(ctx.world, quiet, group, match.id)).toEqual({ 'flag@hq': 2 });
    sealPrematch(ctx.world, quiet, match);
    stockUp(group, { flag: 9 });
    expect(equipmentAt(ctx.world, quiet, group, match.id)).toEqual({ megaphone: 0, drum: 0, flag: 2 });
  });

  it('it can be lost in a clash on the way', () => {
    const lossy = dry((d) => {
      for (const o of Object.values(d.balance.clashes.outcomes)) o.materialLoss = 1;
    });
    const { ctx, group } = led(ROLE.groupLeader, { flag: 6, drum: 2, megaphone: 1 }, 5000, lossy);
    const match = nextHome(ctx);
    ctx.setDate(match.date);
    const before = group.inventory.reduce((n, i) => n + i.quantity, 0);
    expect(openClash(ctx, { place: 'march', opponentClubId: match.away, matchId: match.id, protagonistPresent: false }).ok).toBe(true);
    const record = ctx.world.clashes.history.at(-1)!;
    const fought = !['avoided', 'withdrawn', 'negotiated'].includes(record.resolution);
    expect(group.inventory.reduce((n, i) => n + i.quantity, 0) < before).toBe(fought);
  });
});

describe('a trip that does not leave', () => {
  it('banned: nobody takes anything; cancelled: only our group stays at home', () => {
    for (const status of ['banned', 'cancelled', 'planned'] as const) {
      const { ctx, group } = led(ROLE.groupLeader, { flag: 6, drum: 2, megaphone: 1 });
      const match = ourMatches(ctx.world, false).find((m) => m.away === US && m.date >= ctx.world.date && !m.neutral)!;
      planOf(ctx.world, match.id).travel = { status, clashIds: [], participants: 0 } as never;
      const other = followedGroups(ctx.world).find((g) => g.id !== group.id)!;
      const went = (g: Group) => Object.keys(takenTo(ctx.world, quiet, g, match.id)).length > 0;
      expect([went(group), went(other)], status).toEqual({ banned: [false, false], cancelled: [false, true], planned: [true, true] }[status]);
      // Nothing with them, nothing worn.
      ctx.setDate(match.date);
      match.result = { home: 1, away: 1, aet: false, pens: null, winnerId: null };
      supportSystem.init!(ctx);
      ctx.bus.emit('football:matchPlayed', { matchId: match.id } as never);
      expect([group.wear.megaphone > 0, other.wear.megaphone > 0], status).toEqual([went(group), went(other)]);
    }
  });
});

describe('wear', () => {
  it('a match wears each type by the units taken, the wear and the weather; a whole point is a unit gone', () => {
    const { ctx, group } = led(ROLE.groupLeader, { flag: 6, drum: 2, megaphone: 1 });
    wearOut(ctx, group, { 'flag@hq': 4, 'drum@hq': 2 }, 1.5);
    expect(group.wear.flag).toBeCloseTo(4 * cfg.types.flag.wear * 1.5);
    expect(group.wear.drum).toBeCloseTo(2 * cfg.types.drum.wear * 1.5);
    expect(group.wear.megaphone).toBe(0);
    expect(stockOf(group, 'flag')).toBe(6);
    group.wear.flag = 0.95;
    wearOut(ctx, group, { 'flag@hq': 4 }, 1);
    expect(stockOf(group, 'flag')).toBe(5);
    expect(group.wear.flag).toBeCloseTo(0.95 + 4 * cfg.types.flag.wear - 1);
    // The last one: what comes next starts from new.
    stockUp(group, { flag: 1 });
    group.wear.flag = 0.99;
    wearOut(ctx, group, { 'flag@hq': 1 }, 1);
    expect(stockOf(group, 'flag')).toBe(0);
    expect(group.wear.flag).toBe(0);
  });

  it('every group of the curva wears its own after a match, once, and nobody does when the curva stays at home', () => {
    const { ctx, group } = led(ROLE.groupLeader, { flag: 6, drum: 2, megaphone: 1 });
    const match = nextHome(ctx);
    const taken = followedGroups(ctx.world).map((g) => [g, equipmentAt(ctx.world, quiet, g, match.id)] as const);
    expect(taken.length).toBeGreaterThan(1);
    play(ctx, match);
    for (const [g, units] of taken)
      for (const type of EQUIPMENT) expect(g.wear[type], `${g.name} ${type}`).toBeCloseTo(units[type] * cfg.types[type].wear);
    expect(group.wear.megaphone).toBeGreaterThan(0);

    const home = led(ROLE.groupLeader, { flag: 6, drum: 2, megaphone: 1 });
    const closed = nextHome(home.ctx);
    home.ctx.setDate(closed.date);
    home.ctx.world.clubAffairs!.closure = { matchId: closed.id, choice: 'home', matchesLeft: 1 } as never;
    play(home.ctx, closed);
    for (const g of followedGroups(home.ctx.world)) expect(g.wear).toEqual({ megaphone: 0, drum: 0, flag: 0 });
  });

  it('rain and wind wear more', () => {
    const wet = clubData((d) => {
      d.balance.equipment.weatherWear = { rain: 3, heavyRain: 3, wind: 1 };
      for (const area of Object.values(d.balance.weather.climate)) area.rain = area.rain.map(() => 1);
    });
    const wear = (d: GameData) => {
      const { ctx, group } = led(ROLE.groupLeader, { flag: 6, drum: 2, megaphone: 1 }, 5000, d);
      play(ctx, nextHome(ctx));
      return group.wear.megaphone;
    };
    expect(wear(wet)).toBeCloseTo(3 * wear(quiet));
  });

  it('who runs the material is told when there is no longer enough, once', () => {
    const { ctx, group } = led(ROLE.materialsKeeper, { flag: 4, drum: 2, megaphone: 1 });
    staff(ctx, group, 'flag-waver', 4);
    const tear = () => {
      group.wear.flag = 0.99;
      wearOut(ctx, group, { 'flag@hq': 4 }, 1);
    };
    tear();
    expect(told(ctx)).toEqual(['broken']);
    expect(ctx.world.inbox.at(-1)!.params).toMatchObject({ what: '$t(equipment.list.flag)', cost: price('flag') });
    tear();
    expect(told(ctx)).toHaveLength(1);

    const member = led('card-holder', { flag: 4 });
    member.group.wear.flag = 0.99;
    wearOut(member.ctx, member.group, { 'flag@hq': 4 }, 1);
    expect(stockOf(member.group, 'flag')).toBe(3);
    expect(told(member.ctx)).toEqual([]);
  });
});

describe('buying', () => {
  const buy = (ctx: TestContext, units: Partial<Record<Equipment, number>>) => send(ctx, 'buyEquipment', { units });

  it('the leader pays with the cash of the group, on a line of its own, and it goes in the hq', () => {
    const { ctx, group } = led(ROLE.groupLeader, { flag: 2 });
    expect(buy(ctx, { flag: 3, drum: 1 })).toEqual({ ok: true });
    const cost = 3 * price('flag') + price('drum');
    expect(group.treasury).toBe(5000 - cost);
    expect(group.ledger.at(-1)!.lines).toMatchObject({ equipment: -cost });
    expect(group.ledger.at(-1)!.lines.material).toBeUndefined();
    expect([stockOf(group, 'flag', 'hq'), stockOf(group, 'drum', 'hq')]).toEqual([5, 1]);
  });

  it('not without the money', () => {
    const { ctx, group } = led(ROLE.groupLeader, {}, price('drum') - 1);
    expect(buy(ctx, { drum: 1 })).toEqual(error('noMoney'));
    expect(group.treasury).toBe(price('drum') - 1);
    expect(stockOf(group, 'drum')).toBe(0);
    expect(buy(ctx, { flag: 1 })).toEqual({ ok: true });
  });

  it('not without room: in the hq, or in the homes of who has none', () => {
    const { ctx, group } = led(ROLE.groupLeader, { flag: 49 });
    expect(roomFor(quiet, group)).toBe(1);
    expect(buy(ctx, { flag: 2 })).toEqual(error('noRoom'));
    expect(buy(ctx, { flag: 1 })).toEqual({ ok: true });
    expect(buy(ctx, { megaphone: 1 })).toEqual(error('noRoom'));
    Object.assign(group, { hq: null, inventory: [] });
    addItems(quiet, group, 'flare', cfg.homeRoom - 1);
    expect(buy(ctx, { drum: 2 })).toEqual(error('noRoom'));
    expect(buy(ctx, { drum: 1 })).toEqual({ ok: true });
    expect(stockOf(group, 'drum', 'home')).toBe(1);
  });

  it('the materials-keeper leaves the rent aside, anybody else does not buy', () => {
    const { ctx, group } = led(ROLE.materialsKeeper, {});
    group.treasury += price('drum') - 1 - cashOverRent(quiet, group);
    expect(buy(ctx, { drum: 1 })).toEqual(error('rentAside'));
    group.treasury += 1;
    expect(buy(ctx, { drum: 1 })).toEqual({ ok: true });
    expect(buy(led('card-holder', {}).ctx, { flag: 1 })).toEqual(error('role'));
    expect(buy(setup(quiet), { flag: 1 })).toEqual(error('notMember'));
    expect(buy(ctx, {})).toMatchObject({ errorKey: 'error.command.invalid' });
  });

  it('the screen shows what there is, what is missing and why he cannot buy it', () => {
    const { ctx, group } = led(ROLE.groupLeader, { flag: 1, drum: 2, megaphone: 1 }, price('flag'));
    staff(ctx, group, 'flag-waver', 4);
    staff(ctx, group, 'drummer', 2);
    group.wear.flag = 0.456;
    const view = getEquipmentView(ctx.world, quiet, group);
    expect(view.access).toBe('leader');
    expect(view.rows.map((r) => r.type)).toEqual(['flag', 'drum', 'megaphone']);
    expect(view.rows[0]).toMatchObject({ have: 1, need: 4, wear: 46, price: price('flag'), blockedKey: null });
    expect(view.rows[1]!.blockedKey).toBe('error.equipment.noMoney');
    expect(view.missing).toMatchObject({ cost: 3 * price('flag'), namesKey: 'equipment.list.flag', blockedKey: 'error.equipment.noMoney' });
    group.inventory = [];
    expect(getEquipmentView(ctx.world, quiet, group).rows[0]).toMatchObject({ have: 0, wear: 0 });
    expect(getEquipmentView(led('card-holder', {}).ctx.world, quiet, group).access).toBeNull();
  });
});

describe('the leaders who are not the protagonist', () => {
  const month = (ctx: TestContext) => {
    ctx.setDate(`2026-10-${String(cfg.npc.day).padStart(2, '0')}`);
    equipmentSystem.onDayStart!(ctx);
  };

  it('every other group buys back what it is missing, with its own cash, once a month', () => {
    const { ctx, group } = led(ROLE.groupLeader, {});
    const others = followedGroups(ctx.world).filter((g) => g.id !== group.id);
    for (const g of others) Object.assign(g, { inventory: [], treasury: 5000 });
    ctx.setDate(`2026-10-${String(cfg.npc.day + 1).padStart(2, '0')}`);
    equipmentSystem.onDayStart!(ctx);
    expect(others.every((g) => g.inventory.length === 0)).toBe(true);
    month(ctx);
    for (const g of others) {
      const need = equipmentNeed(quiet, g);
      expect(missingEquipment(quiet, g)).toEqual({ megaphone: 0, drum: 0, flag: 0 });
      expect(g.treasury).toBe(5000 - EQUIPMENT.reduce((n, t) => n + need[t] * price(t), 0));
    }
    // Ours is led by the protagonist: nobody buys for him.
    expect(stockOf(group, 'flag') + stockOf(group, 'megaphone')).toBe(0);
    expect(told(ctx)).toEqual([]);
  });

  it('a small group without money buys what it can, the megaphone first, and never the rent', () => {
    const { ctx } = led(ROLE.groupLeader, {});
    const poor = followedGroups(ctx.world).find((g) => g.id !== ctx.world.members[ctx.world.protagonistId]!.groupId)!;
    Object.assign(poor, { inventory: [], hq: newHq('garage'), treasury: 0 });
    poor.treasury = price('megaphone') + price('flag') - cashOverRent(quiet, poor);
    const aside = poor.treasury - cashOverRent(quiet, poor);
    restock(ctx, poor);
    expect(stockOf(poor, 'megaphone')).toBe(1);
    expect(stockOf(poor, 'drum')).toBe(0);
    expect(poor.treasury).toBeGreaterThanOrEqual(aside);
  });

  it('a member is told what his leader bought, or why he could not, not every month', () => {
    const { ctx, group } = led('card-holder', {});
    staff(ctx, group, 'flag-waver', 4);
    month(ctx);
    expect(told(ctx)).toEqual(['bought']);
    expect(ctx.world.inbox.at(-1)!.money).toEqual({ group: group.treasury - 5000, personal: 0 });
    Object.assign(group, { inventory: [], treasury: 0 });
    restock(ctx, group);
    restock(ctx, group);
    expect(told(ctx)).toEqual(['bought', 'noMoney']);
    ctx.setDate('2027-01-08');
    Object.assign(group, { treasury: 5000 });
    addItems(quiet, group, 'smoke', 50);
    restock(ctx, group);
    expect(told(ctx)).toEqual(['bought', 'noMoney', 'noRoom']);
    expect(group.treasury).toBe(5000);
    // No room and no money either: the money is what he talks about.
    group.treasury = 0;
    ctx.setDate('2027-06-08');
    restock(ctx, group);
    expect(told(ctx).at(-1)).toBe('noMoney');
  });

  it('a unit out of many can wait; the materials-keeper does it himself', () => {
    const { ctx, group } = led('card-holder', { flag: 7, drum: 2, megaphone: 1 });
    staff(ctx, group, 'flag-waver', 8);
    restock(ctx, group);
    expect(stockOf(group, 'flag')).toBe(7);
    stockUp(group, { flag: 6, drum: 2, megaphone: 1 });
    restock(ctx, group);
    expect(stockOf(group, 'flag')).toBe(8);
    const keeper = led(ROLE.materialsKeeper, {});
    restock(keeper.ctx, keeper.group);
    expect(keeper.group.treasury).toBe(5000);
  });

  it('comes after the finances and the places of the month', () => {
    const order = SYSTEM_ORDER.map((s) => s.id);
    expect(order.indexOf('group.equipment')).toBeGreaterThan(order.indexOf('group.hq'));
  });
});

describe('events', () => {
  const real = dataWith(() => undefined);
  const SHOPPING = 'equip-shopping-list';
  function asked(id: string, choice: string, ctx: TestContext): void {
    const def = eventDef(real, id)!;
    const scope = prepareEvent(ctx, def);
    expect(scope, id).not.toBeNull();
    fireEvent(ctx, def, scope!);
    const message = ctx.world.inbox.findLast((m) => m.kind === 'decision')!;
    expect(resolveDecision(ctx, message.id, choice)).toEqual({ ok: true });
  }

  it('the shopping list comes to the leader when something is missing and he can pay for it', () => {
    const { ctx, group } = led(ROLE.groupLeader, { drum: 2, megaphone: 1 }, 5000, real);
    const flags = staff(ctx, group, 'flag-waver', 4).length;
    staff(ctx, group, 'drummer', 2);
    if (!group.roles[ROLE.materialsKeeper]?.length) staff(ctx, group, ROLE.materialsKeeper, 1);
    const def = eventDef(real, SHOPPING)!;
    const comes = () => prepareEvent(ctx, def) !== null;
    expect(comes()).toBe(true);
    group.treasury = 10;
    expect(comes()).toBe(false);
    group.treasury = 5000;
    asked(SHOPPING, 'wait', ctx);
    expect(group.treasury).toBe(5000);
    asked(SHOPPING, 'buy', ctx);
    expect(stockOf(group, 'flag')).toBe(flags);
    expect(group.treasury).toBe(5000 - flags * price('flag'));
    expect(comes()).toBe(false);
  });

  it('a collection pays half of what is bought at most, and there is none when nothing is missing any more', () => {
    const effect = eventDef(real, SHOPPING)!.choices.find((c) => c.id === 'collect')!;
    expect(effect.requires).toEqual(eventDef(real, SHOPPING)!.choices.find((c) => c.id === 'buy')!.requires);
    const { ctx, group } = led(ROLE.groupLeader, { flag: 3, drum: 2, megaphone: 1 }, 5000, real);
    staff(ctx, group, 'flag-waver', 4);
    staff(ctx, group, 'drummer', 2);
    buyMissing(ctx, group, 0.5);
    expect(stockOf(group, 'flag')).toBe(4);
    expect(group.treasury).toBe(5000 - price('flag') / 2);
    buyMissing(ctx, group, 0.5);
    expect(group.treasury).toBe(5000 - price('flag') / 2);
  });

  it('a split drum: thrown away it is one less, paid for it stays', () => {
    const { ctx, group } = led('card-holder', { drum: 2 }, 5000, real);
    staff(ctx, group, 'drummer', 2);
    const match = nextHome(ctx);
    ctx.setDate(match.date);
    const def = eventDef(real, 'equip-drum-split')!;
    const { career } = ctx.world.members[ctx.world.protagonistId] as Protagonist;
    career.lastMatch = { matchId: match.id, date: match.date, home: true, opponentId: match.away, outcome: 'draw', attended: true };
    planOf(ctx.world, match.id);
    // A drum left in the store does not split.
    const taken = group.inventory;
    group.inventory = [];
    expect(prepareEvent(ctx, def)).toBeNull();
    group.inventory = taken;
    const scope = prepareEvent(ctx, def)!;
    expect(scope).not.toBeNull();
    const answer = (choice: string) => {
      fireEvent(ctx, def, scope);
      expect(resolveDecision(ctx, ctx.world.inbox.findLast((m) => m.kind === 'decision')!.id, choice)).toEqual({ ok: true });
    };
    (ctx.world.members[ctx.world.protagonistId] as { personalMoney?: number }).personalMoney = 100;
    answer('pay');
    expect(stockOf(group, 'drum')).toBe(2);
    answer('drop');
    expect(stockOf(group, 'drum')).toBe(1);
  });
});

describe('save and reload', () => {
  it('the wear, the stock and the choice of the plan survive, and the game goes on the same', async () => {
    const { ctx, group } = led(ROLE.groupLeader, { flag: 6, drum: 2, megaphone: 1 });
    const match = nextHome(ctx);
    ctx.setDate(match.date);
    play(ctx, match);
    const next = nextHome(ctx);
    ctx.setDate(addDays(next.date, -3));
    expect(send(ctx, 'setCarried', { matchId: next.id, carried: { 'flag@hq': 2 } })).toEqual({ ok: true });
    group.equipmentToldOn = ctx.world.date;
    const engine = engineOf(ctx);
    const file = createSaveFile(engine.exportWorld());
    const back = (await importSaveFile(await exportSaveFile(file))).world;
    expect(back.groups[group.id]).toMatchObject({ wear: group.wear, inventory: group.inventory, equipmentToldOn: group.equipmentToldOn });
    expect(back.matchdayPlans[next.id]).toMatchObject({ equipmentChosen: true, carried: { 'flag@hq': 2 } });
    const again = engineOf({ ...ctx, world: back } as TestContext);
    const until = `${next.date.slice(0, 7)}-28`;
    for (const e of [engine, again]) engineDays(e, until);
    expect(again.stateHash()).toBe(engine.stateHash());
    expect(unitsOf((t) => stockOf(worldOf(engine).groups[group.id]!, t)).flag).toBeLessThanOrEqual(6);
  });
});

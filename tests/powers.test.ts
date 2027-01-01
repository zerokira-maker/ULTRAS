import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/core/engine';
import { DEEDS, MATCH_PARTS } from '@/data/schemas/powersBalance';
import { PANEL_ACTIONS } from '@/data/schemas/matchdayBalance';
import { askChance, canEdit, deedsOf, ownerOf, panelRight, partRight, rightOf } from '@/sim/career/powers';
import { allMatches } from '@/sim/football/state';
import { emptyPlan } from '@/sim/support/planBase';
import { getCurvaPanelView, getMatchdayPlanView } from '@/sim/support/views';
import { getProtagonist } from '@/sim/members/people';
import { setRelation } from '@/sim/members/relations';
import { addMemberToGroup } from '@/sim/group/membership';
import { protagonistGroupId } from '@/sim/group/queries';
import { dataWith, realData } from './helpers';

const real = realData();
const { powers } = real.balance;
const roles = real.content.roles.roles;

describe('who does what (balance powers.json)', () => {
  it('leaves no role with nothing of its own to do during the match', () => {
    for (const r of roles.filter((x) => x.level >= 1)) {
      const own = deedsOf(real, { roles: [r.id] });
      expect(own, r.id).toContain('sing');
      // Who only carries the card has the voice; every office has something more.
      if (!r.base) expect(own.length, r.id).toBeGreaterThan(1);
    }
    for (const r of roles.filter((x) => x.level === 0))
      expect(deedsOf(real, { roles: [r.id] })).toEqual(['sing']);
  });

  it('a social media manager films and posts, and does not give orders to the flags', () => {
    const who = { roles: ['social-media-manager'] };
    expect(deedsOf(real, who)).toEqual(['sing', 'film', 'post']);
    expect(rightOf(real, who, powers.panel.flags)).toBe('none');
    expect(rightOf(real, who, powers.panel.banner)).toBe('ask');
    expect(rightOf(real, who, powers.areas.page)).toBe('direct');
  });

  it('two offices add up, the board directs the whole match, a head can propose any of it', () => {
    expect(rightOf(real, { roles: ['treasurer', 'sector-chant-leader'] }, powers.panel.chant)).toBe('direct');
    for (const p of [...Object.values(powers.panel), ...Object.values(powers.match)]) {
      expect(rightOf(real, { roles: ['board-member'] }, p)).toBe('direct');
      expect(rightOf(real, { roles: ['treasurer'] }, p)).toBe('ask');
    }
  });

  it('every part and command has somebody below the board who directs it or can propose it', () => {
    for (const p of [
      ...PANEL_ACTIONS.map((a) => powers.panel[a]),
      ...MATCH_PARTS.map((m) => powers.match[m]),
    ])
      expect(p.direct.length + p.ask.length + (p.askLevel ?? 0)).toBeGreaterThan(0);
  });
});

/** A game on the eve of a home match of ours, the protagonist in the group with these roles. */
function eve(role: string, data = real, seed = 5, allAlong = false) {
  const engine = GameEngine.newGame(seed, data);
  const world = engine.world;
  const me = getProtagonist(world);
  const group = Object.values(world.groups).find(
    (g) => g.clubId === world.followedClubId && g.memberIds.length > 5,
  )!;
  addMemberToGroup(world, me.id, group.id);
  me.career.affiliatedGroupId = group.id;
  if (allAlong) me.roles = [role];
  const match = [...allMatches(world)]
    .map((x) => x.match)
    .filter((m) => m.home === world.followedClubId && m.result === null)
    .sort((a, b) => (a.date < b.date ? -1 : 1))[0]!;
  while (world.date < match.date) engine.advanceOneDay();
  getProtagonist(world).career.matchPlan[match.id] = true;
  getProtagonist(world).personalMoney = 500;
  getProtagonist(world).roles = [role];
  return { engine, world, match };
}

const sure = (yes: boolean, more: (d: typeof real) => void = () => undefined) =>
  dataWith((d) => {
    Object.assign(d.balance.powers.ask, yes ? { min: 1, max: 1 } : { min: 0, max: 0 });
    more(d);
  });

describe('proposing', () => {
  it('a yes leaves him that part for that match only, a no is final, and nobody asks for what is not his business', () => {
    const data = sure(true);
    const { engine, world, match } = eve('drummer', data);
    const patch = { chantSetlist: [data.content.chants.chants[0]!.id] };
    const send = (cmd: object) => engine.dispatch(cmd as never);
    expect(send({ type: 'updateMatchdayPlan', matchId: match.id, patch })).toMatchObject({ ok: false });
    expect(getMatchdayPlanView(world, data, match.id).owners.setlist).not.toBeNull();
    expect(send({ type: 'askPlanPart', matchId: match.id, part: 'setlist' })).toEqual({ ok: true });
    expect(partRight(world, data, 'setlist', match.id)).toBe('granted');
    expect(partRight(world, data, 'setlist', 'another')).toBe('ask');
    expect(send({ type: 'updateMatchdayPlan', matchId: match.id, patch })).toEqual({ ok: true });
    expect(send({ type: 'askPlanPart', matchId: match.id, part: 'setlist' })).toMatchObject({
      errorKey: 'error.matchday.plan.asked',
    });
    expect(send({ type: 'askPlanPart', matchId: match.id, part: 'protest' })).toMatchObject({
      errorKey: 'error.matchday.plan.forbidden',
    });
    // There is no trip to a home match.
    expect(send({ type: 'askPlanPart', matchId: match.id, part: 'trip' })).toMatchObject({
      errorKey: 'error.matchday.plan.forbidden',
    });

    const never = eve('drummer', sure(false));
    expect(
      never.engine.dispatch({ type: 'askPlanPart', matchId: never.match.id, part: 'setlist' } as never),
    ).toEqual({ ok: true });
    expect(partRight(never.world, real, 'setlist', never.match.id)).toBe('refused');
    expect(canEdit('refused')).toBe(false);
  });

  it('counts the trust of who decides and his respect, and is never sure nor hopeless', () => {
    const { world } = eve('drummer');
    const p = getProtagonist(world);
    const owner = ownerOf(world, powers.panel.chant)!;
    const group = world.groups[protagonistGroupId(world)!]!;
    expect(group.memberIds).toContain(owner.id);
    const at = (relation: number, respect: number) => {
      p.status.respect = respect;
      setRelation(world, p.id, owner.id, relation);
      return askChance(world, real, powers.panel.chant);
    };
    const low = at(-100, 0);
    expect(low).toBe(powers.ask.min);
    expect(at(0, 50)).toBeGreaterThan(low);
    expect(at(100, 100)).toBeLessThanOrEqual(powers.ask.max);
  });

  it('a match plan saved before there was anything to ask still opens', () => {
    const { world, match } = eve('drummer');
    world.matchdayPlans[match.id] = emptyPlan(world, match.id);
    expect(world.matchdayPlans[match.id]!.asked).toBeUndefined();
    expect(partRight(world, real, 'setlist', match.id)).toBe('ask');
  });
});

describe('what is not up to him is done by the others', () => {
  it('they fill the setlist, the banner of the group and the stewards on the eve, and leave the rest alone', () => {
    const { world, match } = eve('tickets-officer', real, 5, true);
    const plan = world.matchdayPlans[match.id]!;
    const { byOthers, assignmentNeeded } = real.balance.matchday.plan;
    expect(plan.chantSetlist).toHaveLength(byOthers.setlist);
    for (const id of plan.chantSetlist) {
      const chant = real.content.chants.chants.find((c) => c.id === id)!;
      expect([chant.category, chant.type === 'protest'], id).toEqual(['standard', false]);
    }
    expect(plan.banners.map((b) => b.kind)).toEqual(['group']);
    expect(plan.assignments.stewards).toHaveLength(assignmentNeeded.stewards);
    expect(plan.assignments.stewards).not.toContain(world.protagonistId);
    expect(plan.assignments.flagWavers).toEqual([]);
  });

  it('what he directs waits for him', () => {
    const board = eve('board-member', real, 5, true);
    const plan = board.world.matchdayPlans[board.match.id];
    expect(plan?.chantSetlist ?? []).toEqual([]);
    expect(plan?.assignments.stewards ?? []).toEqual([]);
    const chants = eve('sector-chant-leader', real, 5, true);
    const his = chants.world.matchdayPlans[chants.match.id]!;
    expect(his.chantSetlist).toEqual([]);
    expect(his.assignments.stewards.length).toBeGreaterThan(0);
  });
});

describe('during the match', () => {
  const play = (role: string, data = real) => {
    const s = eve(role, data);
    expect(s.engine.dispatch({ type: 'startLiveMatch', matchId: s.match.id })).toEqual({ ok: true });
    s.engine.dispatch({ type: 'advanceLiveMatch', minutes: 5 });
    const panel = s.world.liveMatch!.panel!;
    return { ...s, panel, live: s.world.liveMatch!, send: (cmd: object) => s.engine.dispatch(cmd as never) };
  };

  it('shows only what is up to him: his own deeds, his orders, his proposals', () => {
    const { world, send } = play('social-media-manager');
    const view = getCurvaPanelView(world, real);
    expect(view.there).toBe(true);
    expect(view.deeds.map((d) => d.deed)).toEqual(['sing', 'film', 'post']);
    expect(view.actions.map((a) => [a.action, a.right])).toEqual([['banner', 'ask']]);
    expect(send({ type: 'curvaAction', action: 'flags' })).toMatchObject({
      errorKey: 'error.matchday.panel.forbidden',
    });
    expect(send({ type: 'matchDeed', deed: 'drum' })).toMatchObject({
      errorKey: 'error.matchday.panel.forbidden',
    });
  });

  it('without his orders the curva still opens its choreography and answers the away end', () => {
    const lead = (role: string) => {
      const { panel, live, engine } = play(role);
      Object.assign(panel.setup, { choreographyId: 'scarves', choreographyStrength: 0.8 });
      panel.choreographyLaunched = false;
      panel.rivalChantUntil = live.minutesPlayed + 3;
      panel.answered = false;
      engine.dispatch({ type: 'advanceLiveMatch', minutes: 3 });
      return { panel, done: live.events.flatMap((e) => (e.kind === 'curvaAction' ? [e.action] : [])) };
    };
    const others = lead('treasurer');
    expect(others.panel.choreographyLaunched).toBe(true);
    expect(others.done).toEqual(expect.arrayContaining(['choreography', 'answer']));
    // Who leads is at home: the others see to it.
    const away = eve('board-member');
    getProtagonist(away.world).career.matchPlan[away.match.id] = false;
    away.engine.dispatch({ type: 'startLiveMatch', matchId: away.match.id });
    expect(away.world.liveMatch!.panel!.setup.byOthers).toEqual(['choreography', 'answer']);
    // The board gives the orders: nobody does it in its place.
    const board = lead('board-member');
    expect(board.panel.choreographyLaunched).toBe(false);
    expect(board.done).toEqual([]);
  });

  it('a proposal turned down costs nothing but time', () => {
    const { world, live, panel, send } = play('drummer', sure(false));
    const energy = live[panel.side].curva.energy;
    expect(send({ type: 'curvaAction', action: 'clap' })).toEqual({ ok: true });
    expect(live.events.at(-1)).toMatchObject({ kind: 'curvaAction', action: 'clap', outcome: 'refused' });
    expect(live[panel.side].curva.energy).toBe(energy);
    expect(panel.summary.actions.clap).toBeUndefined();
    expect(send({ type: 'curvaAction', action: 'clap' })).toMatchObject({
      errorKey: 'error.matchday.panel.cooldown',
    });
    expect(panelRight(world, real, 'clap')).toBe('ask');
  });

  it('what he does himself moves the curva at once, with a pause and a limit, and leaves its mark after the match', () => {
    const { world, live, panel, send, engine } = play('treasurer');
    const group = world.groups[protagonistGroupId(world)!]!;
    const [level, cash] = [live[panel.side].curva.level, group.treasury];
    expect(send({ type: 'matchDeed', deed: 'sing' })).toEqual({ ok: true });
    expect(live[panel.side].curva.level).toBeGreaterThan(level);
    expect(send({ type: 'matchDeed', deed: 'sing' })).toMatchObject({
      errorKey: 'error.matchday.panel.cooldown',
    });
    expect(send({ type: 'matchDeed', deed: 'collect' })).toEqual({ ok: true });
    delete panel.cooldowns.collect;
    expect(send({ type: 'matchDeed', deed: 'collect' })).toMatchObject({
      errorKey: 'error.matchday.panel.enough',
    });
    expect(group.treasury).toBe(cash);
    const paid = world.matchdayPlans[live.matchId]!.prematch!.choreography?.paid ?? 0;
    expect(paid).toBe(0);
    engine.dispatch({ type: 'finishLiveMatch' });
    expect(group.treasury).toBeGreaterThan(cash);
  });

  it('calms the tension and talks a sanction down', () => {
    const { panel, send } = play('security-team');
    panel.tension = 50;
    expect(send({ type: 'matchDeed', deed: 'calm' })).toEqual({ ok: true });
    expect(panel.tension).toBeLessThan(45);
    const law = play('legal-head');
    law.panel.summary.sanctionRisks = [0.1, 0.4];
    expect(law.send({ type: 'matchDeed', deed: 'stewards' })).toEqual({ ok: true });
    expect(law.panel.summary.sanctionRisks[0]).toBe(0.1);
    expect(law.panel.summary.sanctionRisks[1]).toBeLessThan(0.4);
  });

  it('from home nobody sings, orders or proposes, whatever his role', () => {
    const { world, send, match } = play('board-member');
    getProtagonist(world).career.matchPlan[match.id] = false;
    expect(getCurvaPanelView(world, real).there).toBe(false);
    expect(send({ type: 'matchDeed', deed: 'sing' })).toMatchObject({
      errorKey: 'error.matchday.panel.absent',
    });
    expect(send({ type: 'curvaAction', action: 'clap' })).toMatchObject({ errorKey: 'error.matchday.panel.absent' });
    expect(send({ type: 'curvaPace', pace: 'push' })).toMatchObject({ errorKey: 'error.matchday.panel.absent' });
    const view = getCurvaPanelView(world, real);
    expect(view.canPace).toBe(false);
    expect([...view.actions, ...view.deeds].every((a) => a.blocked === 'panel.absent')).toBe(true);
    getProtagonist(world).roles = ['drummer'];
    expect(send({ type: 'curvaAction', action: 'chant' })).toMatchObject({
      errorKey: 'error.matchday.panel.absent',
    });
  });

  it('is deterministic, and what he does himself never moves the dice of the match', () => {
    const run = (deeds: boolean) => {
      const { send, live, engine } = play('social-media-manager');
      const before = [...live.rng];
      if (deeds)
        for (const deed of ['sing', 'film', 'post'])
          expect(send({ type: 'matchDeed', deed })).toEqual({ ok: true });
      expect(live.rng).toEqual(before);
      engine.dispatch({ type: 'finishLiveMatch' });
      return engine.stateHash();
    };
    expect(run(true)).toBe(run(true));
    expect(run(true)).not.toBe(run(false));
  });

  it('every deed belongs to somebody', () => {
    for (const d of DEEDS)
      expect(powers.deeds[d].roles.length + (powers.deeds[d].level === undefined ? 0 : 1), d).toBeGreaterThan(
        0,
      );
  });
});

import 'fake-indexeddb/auto';
import { bandOf } from '@/ui/components/bands';
import { describe, expect, it } from 'vitest';
import { ATTRIBUTE_KEYS } from '@/data/schemas/people';
import type { RoleOptionView } from '@/sim/career/views';
import { validateProtagonistSetup } from '@/sim/career/setup';
import { createGameStore } from '@/ui/store/gameStore';
import {
  ATTRIBUTE_GROUPS,
  AGE_RANGE,
  buildSetup,
  canApply,
  characterError,
  defaultForm,
  occupationFitsAge,
  occupationIds,
  parseAge,
  stateOf,
  lacks,
} from '@/ui/screens/career/logic';
import { SCREENS } from '@/ui/uiStore';
import { createSimService } from '@/worker/simService';
import { SaveStore } from '@/save/saveStore';
import { UltrasDb } from '@/save/db';
import { realData } from './helpers';

const role = (over: Partial<RoleOptionView>): RoleOptionView => ({
  roleId: 'r',
  level: 1,
  order: 1,
  held: false,
  current: false,
  past: false,
  applied: false,
  leaves: null,
  blockers: [], weak: [],
  chance: 'medium',
  ...over,
});

describe('career UI logic', () => {
  it('colour bands cover 1-20 monotonically', () => {
    const order = ['poor', 'low', 'mid', 'good', 'high'];
    let last = 0;
    for (let v = 1; v <= 20; v++) {
      const i = order.indexOf(bandOf(v, 'attribute'));
      expect(i).toBeGreaterThanOrEqual(last);
      last = i;
    }
    expect(bandOf(1, 'attribute')).toBe('poor');
    expect(bandOf(20, 'attribute')).toBe('high');
  });

  it('attribute groups list every visible attribute exactly once', () => {
    const all = Object.values(ATTRIBUTE_GROUPS).flat();
    expect([...all].sort()).toEqual([...ATTRIBUTE_KEYS].sort());
  });

  it('screens include the M2 sections and keep saves last', () => {
    for (const s of ['profile', 'career', 'group', 'news']) expect(SCREENS).toContain(s);
    expect(SCREENS.at(-1)).toBe('saves');
  });

  it('default form is valid for the worker; setup leaves empty fields to the engine', () => {
    const form = { ...defaultForm(), clubId: 'x' };
    expect(characterError(form)).toBeNull();
    const setup = buildSetup(form);
    expect(setup.followedClubId).toBe('x');
    expect(setup.protagonist?.firstName).toBeUndefined();
    expect(setup.protagonist?.residence).toBeUndefined();
    expect(validateProtagonistSetup(realData(), setup.protagonist)).toBeNull();
  });

  it('builds a full setup that the worker accepts', () => {
    const form = {
      ...defaultForm(),
      firstName: ' Luca ',
      lastName: 'Rossi',
      gender: 'f' as const,
      ageText: '34',
      occupation: 'worker',
      clubId: 'lazium',
      city: '',
      neighbourhood: 'Testaccio',
      axis: 'left' as const,
      intensity: 'high' as const,
    };
    expect(characterError(form)).toBeNull();
    const setup = buildSetup(form);
    expect(setup.protagonist).toMatchObject({
      firstName: 'Luca',
      age: 34,
      occupation: 'worker',
      residence: { neighbourhood: 'Testaccio' },
      ideology: { axis: 'left', intensity: 80 },
    });
    expect(validateProtagonistSetup(realData(), setup.protagonist, setup.followedClubId)).toBeNull();
  });

  it('age and occupation checks match the worker rules', () => {
    expect(parseAge('15')).toBeNull();
    expect(parseAge(String(AGE_RANGE.min))).toBe(AGE_RANGE.min);
    expect(parseAge('abc')).toBeNull();
    expect(characterError({ ...defaultForm(), ageText: '9' })).toBe('error.career.invalidAge');
    expect(characterError({ ...defaultForm(), ageText: '45', occupation: 'student' })).toBe('error.career.occupationAge');
    const data = realData();
    for (const age of [16, 19, 30, 31, 45, 50]) {
      for (const occupation of occupationIds()) {
        const ui = parseAge(String(age)) !== null && occupationFitsAge(occupation, age);
        const worker = validateProtagonistSetup(data, { age, occupation }) === null;
        expect(ui, `${occupation}@${age}`).toBe(worker);
      }
    }
  });

  it('apolitical orientation ignores the intensity level', () => {
    const a = buildSetup({ ...defaultForm(), axis: 'apolitical', intensity: 'high' });
    expect(a.protagonist?.ideology?.axis).toBe('apolitical');
    expect(a.protagonist?.ideology?.intensity).toBeLessThan(50);
  });

  it('role list helpers', () => {
    const roles = [
      role({ roleId: 'a', level: 0, blockers: ['notApplicable'] }),
      role({ roleId: 'b', level: 1 }),
      role({ roleId: 'c', level: 1, held: true, blockers: ['alreadyHeld'] }),
      role({ roleId: 'd', level: 2, blockers: ['respect'] }),
      role({ roleId: 'e', level: 2, applied: true, blockers: ['pending'] }),
    ];
    expect(canApply(roles[1] as RoleOptionView)).toBe(true);
    expect(canApply(roles[2] as RoleOptionView)).toBe(false);
    expect(canApply(roles[3] as RoleOptionView)).toBe(false);
    expect(canApply(roles[4] as RoleOptionView)).toBe(false);
    // "c" is held only because a higher one implies it: a step already done.
    expect(roles.map(stateOf)).toEqual(['ladder', 'open', 'past', 'locked', 'applied']);
    expect(stateOf(role({ held: true, current: true, blockers: ['alreadyHeld'] }))).toBe('held');
    expect(stateOf(role({ blockers: ['below'] }))).toBe('below');
    expect(stateOf(role({ past: true, blockers: ['below'] }))).toBe('past');
    // Had once, and open again: what counts is that he can apply.
    expect(stateOf(role({ past: true }))).toBe('open');
    expect(lacks(role({ blockers: ['noVacancy', 'respect', 'pending', 'requiresRole'] }))).toEqual(['requiresRole', 'respect', 'noVacancy']);
  });
});

describe('game store: character creation and decisions', () => {
  const setup = () => {
    const service = createSimService({
      loadData: realData,
      store: new SaveStore(new UltrasDb(`career-ui-${Math.random()}`)),
    });
    return { service, store: createGameStore(() => service) };
  };

  it('creates a game with the protagonist setup and shows it in the profile', async () => {
    const { service, store } = setup();
    const form = { ...defaultForm(), firstName: 'Luca', lastName: 'Rossi', ageText: '22', axis: 'right' as const };
    await store.getState().actions.newGame(5, buildSetup(form));
    expect(store.getState().errorKey).toBeNull();
    const p = await service.getProtagonist();
    expect(p).toMatchObject({ firstName: 'Luca', lastName: 'Rossi', age: 22 });
    expect(p.ideology.axis).toBe('right');
    expect(store.getState().snapshot?.protagonist.name).toBe('Luca Rossi');
  });

  it('rejects an invalid setup with an error.career key and no game', async () => {
    const { store } = setup();
    await store.getState().actions.newGame(5, { protagonist: { age: 5 } });
    expect(store.getState().errorKey).toBe('error.career.invalidAge');
    expect(store.getState().snapshot).toBeNull();
    await store.getState().actions.newGame(5, { protagonist: { age: 45, occupation: 'student' } });
    expect(store.getState().errorKey).toBe('error.career.occupationAge');
  });

  it('level 0 actions and career errors go through dispatch', async () => {
    const { service, store } = setup();
    const { actions } = store.getState();
    await actions.newGame(8, { protagonist: { age: 22, occupation: 'worker' } });
    expect((await actions.dispatch({ type: 'setStandPosition', position: 'curva-core' })).ok).toBe(true);
    expect((await service.getCareerOptions()).standPosition).toBe('curva-core');
    const res = await actions.dispatch({ type: 'applyForRole', roleId: 'president' });
    expect(res.ok).toBe(false);
    expect(store.getState().errorKey).toMatch(/^error\.career\./);
    const plans = await service.getMatchPlans(3);
    expect(plans.length).toBeGreaterThan(0);
    const first = plans[0];
    expect((await actions.dispatch({ type: 'planMatch', matchId: first?.matchId, attend: !first?.attend })).ok).toBe(true);
    expect((await service.getMatchPlans(1))[0]?.attend).toBe(!first?.attend);
  });

  it('a decision message exposes its choices and can be resolved', async () => {
    const { service, store } = setup();
    const { actions } = store.getState();
    await actions.newGame(2024, { protagonist: { age: 24, occupation: 'worker' } });
    await actions.dispatch({ type: 'setStandPosition', position: 'curva-core' });
    let decisionId: string | null = null;
    for (let i = 0; i < 400 && decisionId === null; i++) {
      await actions.continueGame();
      decisionId =
        store.getState().snapshot?.inbox.find((m) => m.kind === 'decision' && m.resolved !== true)?.id ?? null;
    }
    expect(decisionId, 'no decision within 400 continues').not.toBeNull();
    const view = await service.getDecision(decisionId ?? '');
    expect(view?.resolved).toBe(false);
    const choice = view?.choices.find((c) => c.available);
    expect(choice).toBeDefined();
    const res = await actions.dispatch({ type: 'resolveDecision', messageId: decisionId, choiceId: choice?.id });
    expect(res.ok).toBe(true);
    const after = await service.getDecision(decisionId ?? '');
    expect(after?.resolved).toBe(true);
    expect(after?.chosenId).toBe(choice?.id);
    expect(store.getState().snapshot?.inbox.find((m) => m.id === decisionId)?.resolved).toBe(true);
    // Answering twice is rejected with an events error key.
    const again = await actions.dispatch({ type: 'resolveDecision', messageId: decisionId, choiceId: choice?.id });
    expect(again.ok).toBe(false);
    expect(store.getState().errorKey).toBe('error.events.alreadyResolved');
  });
});

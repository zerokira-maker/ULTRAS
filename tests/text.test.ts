import { describe, expect, it } from 'vitest';
import i18next from 'i18next';
import { resolveText } from '@/core/text';
import { buildTextCatalog, hasTextKey } from '@/data/textCatalog';
import { registerFormatters, resources } from '@/i18n';
import { dataWith, testContext } from './helpers';

describe('text catalog', () => {
  it('counts variants and strips i18next suffixes', () => {
    const cat = buildTextCatalog({
      a: { b: { v1: 'x', v1_f: 'y', v2: 'z', v3_other: 'w' } },
      c: { d_one: '1', d_other: 'n', e_f: 'f', e: 'm' },
    });
    expect(cat.variants['a.b']).toBe(3);
    expect(hasTextKey(cat, 'a.b')).toBe(true);
    expect(hasTextKey(cat, 'c.d')).toBe(true);
    expect(hasTextKey(cat, 'c.e')).toBe(true);
    expect(hasTextKey(cat, 'c.x')).toBe(false);
  });
});

describe('resolveText', () => {
  it('returns plain keys unchanged without consuming the RNG', () => {
    const ctx = testContext();
    const before = ctx.rng.getState();
    expect(resolveText(ctx, 'inbox.career.fired.title')).toBe('inbox.career.fired.title');
    expect(ctx.rng.getState()).toEqual(before);
  });

  it('never repeats one of the last N variants', () => {
    const data = dataWith((d) => {
      d.text.variants['t.k'] = 5;
      d.text.variants['t.two'] = 2;
      d.balance.text.antiRepetitionMemory = 3;
    });
    const ctx = testContext(data);
    const picks = Array.from({ length: 200 }, () => resolveText(ctx, 't.k'));
    for (let i = 3; i < picks.length; i++) {
      expect(new Set(picks.slice(i - 3, i + 1)).size, `window at ${i}`).toBe(4);
    }
    expect(new Set(picks).size).toBe(5);
    expect(ctx.world.textMemory['t.k']).toHaveLength(3);
    // Two variants: memory capped at 1 -> strict alternation.
    const two = Array.from({ length: 6 }, () => resolveText(ctx, 't.two'));
    for (let i = 1; i < two.length; i++) expect(two[i]).not.toBe(two[i - 1]);
  });
});

describe('i18next rendering of simulation texts', () => {
  it('handles context, plurals, gender formatter and nested content names', async () => {
    const i18n = i18next.createInstance();
    await i18n.init({
      resources,
      lng: 'it',
      interpolation: { prefix: '{', suffix: '}', escapeValue: false },
    });
    registerFormatters(i18n);
    expect(i18n.t('inbox.career.roleGranted.body', { roleId: 'flag-waver', group: 'Ultras X' })).toBe(
      'Da oggi sei Sbandieratore del gruppo Ultras X.',
    );
    const welcome = 'event.curva-welcome.body.v1';
    expect(i18n.t(welcome, { club: 'C', context: 'f' })).toContain('stavolta');
    expect(i18n.t(welcome, { club: 'C', context: 'm' })).not.toContain('stavolta');
    i18n.addResource(
      'it',
      'translation',
      'test.g',
      '{friend_g, gender(m: il tuo amico; f: la tua amica)} {friend}',
    );
    expect(i18n.t('test.g', { friend: 'Sara', friend_g: 'f' })).toBe('la tua amica Sara');
    i18n.addResources('it', 'translation', {
      'test.p_one': '{count} partita',
      'test.p_other': '{count} partite',
    });
    expect(i18n.t('test.p', { count: 2 })).toBe('2 partite');
  });
});

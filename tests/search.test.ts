import { describe, expect, it } from 'vitest';
import itJson from '@/i18n/it.json';
import { getSearchIndex } from '@/sim/searchIndex';
import { buildEntries, foldText, MAX_PER_KIND, search } from '@/ui/search/logic';
import { SCREENS } from '@/ui/uiStore';
import { realData, testContext } from './helpers';

const index = {
  clubs: [{ id: 'c1', name: 'AS Rometta', city: 'Roma' }, { id: 'c2', name: 'Città Alta', city: 'Bergamo' }],
  groups: [{ id: 'g1', name: 'The Rom', clubId: 'c1', ours: true }, { id: 'g2', name: "Gioventù d'Alta", clubId: 'c2', ours: false }],
  footballers: Array.from({ length: 9 }, (_, i) => ({ id: `f${i}`, name: `Romano Prova${i}`, clubId: 'c2' })),
  members: [{ id: 'm1', name: 'Àlex Rometti', groupId: 'g1', group: 'The Rom' }],
};
const entries = buildEntries(index, [{ screen: 'results', name: 'Risultati' }]);
const names = (q: string): string[] => search(entries, q).flatMap((g) => g.entries.map((e) => e.name));

describe('search bar', () => {
  it('ignores case, accents and apostrophes', () => {
    expect(foldText("  GIOVENTÙ  d’Alta ")).toBe('gioventu d alta');
    expect(names('citta')).toEqual(['Città Alta']);
    expect(names('ALEX')).toEqual(['Àlex Rometti']);
    expect(names("d'alta")).toEqual(["Gioventù d'Alta"]);
    expect(names('   ')).toEqual([]);
    expect(names('zzz')).toEqual([]);
  });

  it('groups by kind in a fixed order, names that start so first, with a limit', () => {
    const found = search(entries, 'rom');
    expect(found.map((g) => g.kind)).toEqual(['club', 'group', 'footballer', 'member']);
    expect(found[2]!.entries).toHaveLength(MAX_PER_KIND);
    const two = search(buildEntries({ ...index, clubs: [{ id: 'a', name: 'Alta Roma', city: '' }, { id: 'b', name: 'Roma Alta', city: '' }, { id: 'c', name: 'Aroma', city: '' }] }, []), 'rom');
    expect(two[0]!.entries.map((e) => e.name)).toEqual(['Roma Alta', 'Alta Roma', 'Aroma']);
  });

  it('says next to each name what tells it from the others', () => {
    const detail = (q: string) => search(entries, q)[0]!.entries[0]!.detail;
    expect(detail('rometta')).toBe('Roma');
    expect(detail('the rom')).toBe('AS Rometta');
    expect(detail('romano')).toBe('Città Alta');
    expect(detail('alex')).toBe('The Rom');
  });

  it('the names of a real game carry no attribute and no figure, and every one can be found', () => {
    const ctx = testContext(realData(), 21);
    const real = getSearchIndex(ctx.world, ctx.data);
    expect(real.clubs).toHaveLength(100);
    expect(real.footballers.length).toBeGreaterThan(1000);
    expect(new Set(real.members.flatMap((m) => Object.keys(m)))).toEqual(new Set(['id', 'name', 'groupId', 'group']));
    expect(new Set(real.footballers.flatMap((f) => Object.keys(f)))).toEqual(new Set(['id', 'name', 'clubId']));
    expect(new Set(real.groups.flatMap((g) => Object.keys(g)))).toEqual(new Set(['id', 'name', 'clubId', 'ours']));
    expect(real.members.some((m) => m.id === ctx.world.protagonistId)).toBe(false);
    const all = buildEntries(real, SCREENS.map((screen) => ({ screen, name: itJson.nav[screen] })));
    expect(search(all, 'pezze').at(-1)).toMatchObject({ kind: 'screen' });
    const started = performance.now();
    for (let i = 0; i < 20; i++) search(all, 'a');
    expect((performance.now() - started) / 20).toBeLessThan(30);
  });
});

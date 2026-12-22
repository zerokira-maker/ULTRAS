import { describe, expect, it } from 'vitest';
import { neighbourhoodsOf } from '@/data/neighbourhoods';
import en from '@/i18n/en.json';
import it_ from '@/i18n/it.json';
import { validateProtagonistSetup } from '@/sim/career/setup';
import { buildSetup, defaultForm } from '@/ui/screens/career/logic';
import { realData } from './helpers';

const data = realData();
const { clubs } = data.world.clubs;
const lists = data.world.neighbourhoods;
const clubIn = (city: string) => clubs.find((c) => c.city === city)!.id;

describe('neighbourhoods', () => {
  it('every club city offers a list, real or generic', () => {
    for (const c of clubs) expect(neighbourhoodsOf(lists, clubs, c.city)?.options.length).toBeGreaterThan(0);
    expect(neighbourhoodsOf(lists, clubs, ' roma ')).toMatchObject({ city: 'Roma' });
    expect(neighbourhoodsOf(lists, clubs, 'Albino')?.options).toEqual(lists.generic);
    expect(neighbourhoodsOf(lists, clubs, 'Atlantide')).toBeNull();
  });

  it('every generic zone has a label in both languages', () => {
    for (const zone of lists.generic) {
      expect(it_.neighbourhood).toHaveProperty(zone);
      expect(en.neighbourhood).toHaveProperty(zone);
    }
  });

  it('the engine refuses a neighbourhood of another city', () => {
    const check = (residence: { city?: string; neighbourhood: string }, clubId = clubIn('Bergamo')) =>
      validateProtagonistSetup(data, { residence }, clubId);
    expect(check({ neighbourhood: 'Redona' })).toBeNull();
    expect(check({ neighbourhood: 'Testaccio' })).toBe('error.career.neighbourhood');
    expect(check({ city: 'Roma', neighbourhood: 'Testaccio' })).toBeNull();
    expect(check({ city: 'Atlantide', neighbourhood: 'centre' })).toBe('error.career.neighbourhood');
  });

  it('the form drops a choice that does not belong to the city', () => {
    const form = { ...defaultForm(), clubId: clubIn('Bergamo'), neighbourhood: 'Redona' };
    expect(buildSetup(form).protagonist?.residence).toEqual({ neighbourhood: 'Redona' });
    expect(buildSetup({ ...form, city: 'roma' }).protagonist?.residence).toEqual({ city: 'Roma' });
    expect(buildSetup({ ...form, city: 'Atlantide' }).protagonist?.residence).toEqual({ city: 'Atlantide' });
  });
});

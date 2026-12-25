import { beforeAll, describe, expect, it } from 'vitest';
import i18next, { initI18n } from '@/i18n';

/** Some groups are called «Gruppo ...»: the texts say "il gruppo {group}", the word must not come twice. */
describe('groups called «Gruppo»', () => {
  beforeAll(async () => {
    await initI18n('it');
  });

  it('says the word once', () => {
    const t = (key: string, params: Record<string, string>) => i18next.t(key, params);
    expect(t('curva.episode.dissolved', { group: 'Gruppo Caruggi' })).toBe('Il Gruppo Caruggi si scioglie.');
    expect(t('curva.episode.merged', { group: 'Gruppo Caruggi', other: 'Gruppo Mole' })).toBe(
      'Il Gruppo Caruggi si unisce al Gruppo Mole.',
    );
  });

  it('leaves the other names alone', () => {
    expect(i18next.t('curva.episode.dissolved', { group: 'Ultras Genova' })).toBe('Il gruppo Ultras Genova si scioglie.');
    expect(i18next.t('curvaUi.column.group')).toBe('Gruppo');
  });
});

/** The boxes that explain the game (src/ui/guide): a text for everything, and nothing the rules do not say. */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';
import it_ from '@/i18n/it.json';
import en from '@/i18n/en.json';
import { DEEDS, GROUP_AREAS, MATCH_PARTS } from '@/data/schemas/powersBalance';
import { PANEL_ACTIONS } from '@/data/schemas/matchdayBalance';
import { ANY_ATTRIBUTE_KEYS } from '@/data/schemas/people';
import { ROLE_AREAS } from '@/data/schemas/content';
import { opens, roleOf, ROLES, usesOf, workOf } from '@/ui/guide/rules';
import { realData } from './helpers';

const { balance } = realData();
const words = { it: it_.guide as any, en: en.guide as any };

describe('texts of the boxes', () => {
  it('every role, attribute, part of the match and level has its text in both languages', () => {
    for (const g of [words.it, words.en]) {
      expect(Object.keys(g.attribute).sort()).toEqual([...ANY_ATTRIBUTE_KEYS].sort());
      expect(Object.keys(g.part).sort()).toEqual([...MATCH_PARTS].sort());
      expect(Object.keys(g.command).sort()).toEqual([...PANEL_ACTIONS].sort());
      expect(Object.keys(g.area).sort()).toEqual([...GROUP_AREAS].sort());
      expect(Object.keys(g.level)).toEqual(['0', '1', '2', '3', '4', '5']);
      expect(Object.keys(g.ladder).sort()).toEqual(
        ROLES.filter((r) => r.auto)
          .map((r) => r.id)
          .sort(),
      );
    }
    for (const r of ROLES) expect((it_.role as any)[r.id].description, r.id).toBeTruthy();
    for (const d of DEEDS) expect((it_.matchday.panel.deed as any)[d], d).toBeTruthy();
  });

  it('the levels do what their texts say (guide.level): change both', () => {
    const { commands } = balance.group;
    expect(balance.powers.match.carried.askLevel).toBe(1);
    expect(commands.proposeAppointment.minLevel).toBe(2);
    expect(balance.powers.askFromLevel).toBe(3);
    expect(commands.discipline.minLevel).toEqual({ warn: 3, suspend: 4, demote: 4, expel: 5 });
    expect([
      balance.powers.boardLevel,
      balance.clashes.decision.groupLevel,
      balance.career.motion.minLevel,
    ]).toEqual([4, 4, 4]);
    expect([commands.directAppointment.minLevel, commands.setLine.minLevel]).toEqual([5, 5]);
  });

  it('a box never says how much a hidden attribute is worth', () => {
    for (const g of [words.it, words.en])
      for (const text of Object.values<string>(g.attribute)) expect(text).not.toMatch(/\{|\d/);
  });
});

describe('what the roles do and where they lead', () => {
  it('every office of the first three levels is in a branch of the tree, the others are not', () => {
    for (const r of ROLES) expect(r.area !== null, r.id).toBe(!r.base && r.level >= 1 && r.level <= 3);
    for (const a of ROLE_AREAS)
      expect(
        ROLES.some((r) => r.area === a),
        a,
      ).toBe(true);
  });

  it('says what a role does itself, directs and can only propose', () => {
    expect(workOf('social-media-manager')).toEqual({
      deeds: ['film', 'post'],
      directs: ['guide.area.page'],
      asks: ['guide.part.banners', 'guide.part.carried', 'guide.command.banner'],
    });
    expect(workOf('board-member')).toMatchObject({ directs: ['guide.wholeMatch'], asks: [] });
    expect(workOf('group-leader').directs).toEqual(['guide.wholeMatch', 'guide.wholeGroup']);
    expect(workOf('treasurer')).toMatchObject({ deeds: ['collect'], asks: ['guide.restOfMatch', 'guide.area.banned'] });
    expect(workOf('occasional-fan')).toEqual({ deeds: [], directs: [], asks: [] });
  });

  it('the way up has no dead end below the board, and the uses of an attribute come from the roles', () => {
    for (const r of ROLES.filter((x) => x.level === 3)) expect(opens(r.id), r.id).toContain('board-member');
    expect(opens('capo-ultras')).toEqual([]);
    expect(usesOf('rhythm')).toEqual({ roles: ['drummer'], deeds: ['drum'] });
    expect(roleOf('drummer').area).toBe('voice');
  });
});

/** The boxes on the fixed words of the screens: every word has its text, every text its word, and what they say is true. */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import it_ from '@/i18n/it.json';
import en from '@/i18n/en.json';
import { INTERRUPT_REASONS } from '@/core/interrupts';
import { ROLE_AREAS } from '@/data/schemas/content';
import { BANNER_TOPICS, PANEL_ACTIONS } from '@/data/schemas/matchdayBalance';
import { DEEDS } from '@/data/schemas/powersBalance';
import { CASH_KINDS, LEGAL_KINDS } from '@/sim/economy/ledger';
import { PURSE_KINDS } from '@/sim/economy/purse';
import { RIVALRY_TYPES } from '@/sim/rivals/types';
import { ARRIVALS, ASSIGNMENT_ROLES } from '@/sim/support/types';
import { NUMBERS, ROLES } from '@/ui/guide/rules';
import { ATTRIBUTE_GROUPS, occupationIds } from '@/ui/screens/career/logic';
import { SCREENS } from '@/ui/uiStore';
import { realData } from './helpers';

const { balance } = realData();
const guides = [it_.guide as any, en.guide as any];
const LEVELS = ['0', '1', '2', '3', '4', '5'];

/** What a topic written with a variable stands for. A new one in a screen has to be added here. */
const VARIABLE: Record<string, readonly string[]> = {
  'screen.${screen}': SCREENS,
  'screen.${s}': SCREENS,
  'level.${level}': LEVELS,
  'level.${p.level}': LEVELS,
  'level.${g.permissions.level}': LEVELS,
  'stat.${TOPIC[k]}': ['groupRespect', 'reputation', 'publicImage', 'cohesion', 'groupHeat'],
  'word.career.${v}': ['now', 'roles'],
  'word.career.${a}': ROLE_AREAS,
  'word.fanbases.${type}': RIVALRY_TYPES,
  'word.fanbases.${pair.type}': RIVALRY_TYPES,
  'word.finance.${k}': [...CASH_KINDS, 'net'],
  'word.finance.${kind}': CASH_KINDS,
  'word.fund.${kind}': LEGAL_KINDS,
  'word.purse.${kind}': PURSE_KINDS,
  'word.match.${d.deed}': DEEDS,
  'word.match.${a.action}': PANEL_ACTIONS,
  'word.match.${pace}': ['save', 'normal', 'push'],
  'word.members.${a}': Object.keys(balance.group.commands.discipline.minLevel),
  'word.newGame.${id}': occupationIds(),
  'word.plan.${role}': ASSIGNMENT_ROLES,
  'word.plan.${p}': Object.keys(balance.matchday.protests),
  'word.plan.${a}': ARRIVALS,
  'word.plan.topic.${x.topic}': BANNER_TOPICS,
  'word.profile.${g}': Object.keys(ATTRIBUTE_GROUPS),
  'word.profile.${id}': ['months', 'seasons'],
  'word.settings.${reason}': INTERRUPT_REASONS.filter((r) => r !== 'decision'),
  'word.table.${key}': ['played', 'won', 'drawn', 'lost', 'gf', 'ga', 'gd', 'points'],
};

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    return e.isDirectory() ? sources(path) : path.endsWith('.tsx') ? [readFileSync(path, 'utf8')] : [];
  });

/** Every topic the screens name, the variable ones spelled out. */
function topicsUsed(): Set<string> {
  const used = new Set<string>();
  for (const text of sources('src/ui')) {
    for (const [, topic] of text.matchAll(/['"]((?:word|screen|stat|level)\.[\w.-]+)['"]/g)) used.add(topic!);
    for (const [, topic] of text.matchAll(/`((?:word|screen|stat|level)\.[^`]*\$\{[^`]*)`/g)) {
      const values = VARIABLE[topic!];
      expect(values, `${topic} is not in VARIABLE`).toBeDefined();
      for (const v of values!) used.add(topic!.replace(/\$\{.*\}/, v));
    }
  }
  return used;
}

const textOf = (guide: any, topic: string): unknown => topic.split('.').reduce((o, k) => o?.[k], guide);
const leaves = (o: any, path: string): string[] =>
  typeof o === 'string' ? [path] : Object.keys(o).flatMap((k) => leaves(o[k], `${path}.${k}`));

describe('boxes of the words on the screens', () => {
  const used = topicsUsed();

  it('every word has its text in both languages, and no text is left without its word', () => {
    expect(used.size).toBeGreaterThan(300);
    for (const guide of guides) {
      for (const topic of used) expect(textOf(guide, topic), topic).toBeTypeOf('string');
      const written = ['word', 'screen'].flatMap((k) => leaves(guide[k], k));
      expect(written.filter((topic) => !used.has(topic))).toEqual([]);
    }
  });

  it('the numbers they name are read from the balance', () => {
    for (const guide of guides)
      for (const topic of ['word', 'screen', 'stat', 'level'].flatMap((k) => leaves(guide[k], k)))
        for (const [, name] of (textOf(guide, topic) as string).matchAll(/\{(\w+)/g))
          expect((NUMBERS as any)[name!], `${topic}: {${name}}`).toBeTypeOf('number');
  });

  it('what they say without a number is still so: change both', () => {
    // Goals: January and July. Season ticket: summer. Head to head before goal difference.
    expect(balance.goals.renewMonths).toEqual([1, 7]);
    expect(balance.career.seasonTicket.months).toEqual([6, 7, 8]);
    expect(balance.football.tiebreakers[0]).toBe('headToHeadPoints');
    // The only thing to pay at the door is the card.
    expect(ROLES.filter((r) => r.fee > 0).map((r) => r.id)).toEqual(['card-holder']);
    // The body from thirty on.
    expect(balance.members.aging.rules.find((r) => r.keys.includes('physique'))?.fromAge).toBe(30);
    // Trains stop at stations, the others at service areas; cars are checked least.
    const { transports } = balance.trips;
    expect(transports.train.places).toMatchObject({ serviceArea: 0 });
    for (const kind of ['coach', 'minivan', 'car'] as const) expect(transports[kind].places.station).toBe(0);
    for (const kind of ['coach', 'minivan', 'train', 'plane'] as const)
      expect(transports[kind].check).toBeGreaterThan(transports.car.check);
    // Banners: the political one is stopped most, and costs most in image and attention.
    const { political, ...others } = balance.matchday.banners.topics;
    for (const other of Object.values(others)) {
      expect(political.confiscationRisk).toBeGreaterThan(other.confiscationRisk);
      expect(political.publicImage).toBeLessThan(other.publicImage);
      expect(political.heat).toBeGreaterThan(other.heat);
    }
    // The one against the club brings the most respect; those two and the one on the rivals risk a fine.
    const { topics } = balance.matchday.banners;
    expect(Math.max(...Object.values(topics).map((x) => x.respect))).toBe(topics.club.respect);
    expect([topics.club, topics.political].every((x) => x.sanctionRisk > 0)).toBe(true);
    // Protests: each costs more than the one before, only the last one risks a sanction.
    const { silence, strike, walkout } = balance.matchday.protests;
    expect(walkout.clubRelation).toBeLessThan(strike.clubRelation);
    expect(strike.clubRelation).toBeLessThan(silence.clubRelation);
    expect([silence.sanctionRisk, strike.sanctionRisk]).toEqual([0, 0]);
    expect(walkout.sanctionRisk).toBeGreaterThan(0);
  });
});

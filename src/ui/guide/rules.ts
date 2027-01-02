/**
 * What the roles are, ask for and allow, read from the same data the simulation uses (roles.json, powers.json):
 * the boxes and the tree of the career never say something the rules do not. Nothing here depends on the game in progress.
 */
import careerBalance from '@/data/balance/career.json';
import goalsBalance from '@/data/balance/goals.json';
import groupBalance from '@/data/balance/group.json';
import hqBalance from '@/data/balance/hq.json';
import lawBalance from '@/data/balance/law.json';
import matchdayBalance from '@/data/balance/matchday.json';
import politicsBalance from '@/data/balance/politics.json';
import powersJson from '@/data/balance/powers.json';
import purseBalance from '@/data/balance/purse.json';
import rivalsBalance from '@/data/balance/rivals.json';
import honourBalance from '@/data/balance/honour.json';
import rolesJson from '@/data/content/roles.json';
import type { GameData } from '@/data/loader';
import { rolesFileSchema, type RoleDef } from '@/data/schemas/content';
import {
  DEEDS,
  GROUP_AREAS,
  MATCH_PARTS,
  powersBalanceSchema,
  type Deed,
  type GroupArea,
} from '@/data/schemas/powersBalance';
import { PANEL_ACTIONS } from '@/data/schemas/matchdayBalance';
import { ANY_ATTRIBUTE_KEYS, type AnyAttributeKey } from '@/data/schemas/people';
import { deedsOf, rightOf, type Right } from '@/sim/career/powers';

export const ROLES: readonly RoleDef[] = rolesFileSchema.parse(rolesJson).roles;
const powers = powersBalanceSchema.parse(powersJson);
/** The part of the data the rules of powers.ts read. */
const rules = { balance: { powers }, content: { roles: { roles: ROLES } } } as unknown as GameData;

const byId = new Map(ROLES.map((r) => [r.id, r]));
export const roleOf = (id: string): RoleDef => byId.get(id)!;

/** The roles that ask for this one. */
export const opens = (id: string): string[] =>
  ROLES.filter((r) => r.requires.anyRole.includes(id)).map((r) => r.id);

export interface RoleWork {
  /** What only his role does at the match: singing is for everybody. */
  deeds: Deed[];
  /** i18n keys of what he directs and of what he can only propose. */
  directs: string[];
  asks: string[];
}

export function workOf(id: string): RoleWork {
  const { level } = roleOf(id);
  const who = { roles: [id] };
  const deeds = deedsOf(rules, who).filter((d) => d !== 'sing');
  const match = [
    ...MATCH_PARTS.map((p) => [`guide.part.${p}`, rightOf(rules, who, powers.match[p])] as const),
    ...PANEL_ACTIONS.map((a) => [`guide.command.${a}`, rightOf(rules, who, powers.panel[a])] as const),
  ];
  const areas = GROUP_AREAS.map((a): readonly [string, Right] => {
    const { direct, ask } = powers.areas[a];
    // The leader answers for everything.
    return [
      `guide.area.${a}`,
      level >= 5 || direct.includes(id) ? 'direct' : ask.includes(id) ? 'ask' : 'none',
    ];
  });
  const having = (right: Right): string[] => {
    const own = areas.filter(([, r]) => r === right).map(([key]) => key);
    // From here on it is the whole match: a list of twenty things says less.
    const whole =
      right === 'direct'
        ? level >= powers.boardLevel
        : level >= powers.askFromLevel && level < powers.boardLevel;
    if (level >= 5 && right === 'direct') return ['guide.wholeMatch', 'guide.wholeGroup'];
    return [
      ...(whole
        ? [right === 'direct' ? 'guide.wholeMatch' : 'guide.restOfMatch']
        : match.filter(([, r]) => r === right).map(([key]) => key)),
      ...own,
    ];
  };
  return { deeds, directs: having('direct'), asks: having('ask') };
}

/** Who can do something of an area of the group, from the top: the leader answers for everything. */
export const whoCan = (area: GroupArea): string[] => [
  ...new Set(['group-leader', ...powers.areas[area].direct, ...powers.areas[area].ask]),
];

/** The roles that ask for this attribute, and the deeds it makes better. */
export function usesOf(key: AnyAttributeKey): { roles: string[]; deeds: Deed[] } {
  return {
    roles: ROLES.filter((r) => r.keyAttributes.includes(key)).map((r) => r.id),
    deeds: DEEDS.filter((d) => powers.deeds[d].attribute === key),
  };
}

export const isAttribute = (key: string): key is AnyAttributeKey =>
  (ANY_ATTRIBUTE_KEYS as readonly string[]).includes(key);

/** What a box can be about: its text is guide.<topic>. */
export type Topic = `${'attribute' | 'stat' | 'word' | 'screen' | 'level'}.${string}`;

/** Numbers of the balance the texts name, so that they never say an old one. */
export const NUMBERS = {
  matches: careerBalance.level0.curvaFanMinCurvaMatches,
  visits: careerBalance.level0.sympathizerMinHubVisits,
  goalsFollowed: goalsBalance.maxActive,
  groupGoals: goalsBalance.group.perSeason,
  oddJobsBelow: purseBalance.oddJobs.below,
  boardLevel: powers.boardLevel,
  evictionMonths: hqBalance.evictionMonths,
  suspendDays: groupBalance.commands.discipline.suspend.days,
  maxTwins: rivalsBalance.twinning.maxOwn,
  honourMonth: honourBalance.monthMax,
  silence: matchdayBalance.protests.silence.minutes,
  strike: matchdayBalance.protests.strike.minutes,
  walkout: matchdayBalance.protests.walkout.minutes,
  stewards: matchdayBalance.plan.assignmentNeeded.stewards,
  strict: lawBalance.thresholds.strictChecks,
  search: lawBalance.thresholds.search,
  convocation: lawBalance.thresholds.convocation,
  measures: politicsBalance.limits.perSeason,
};

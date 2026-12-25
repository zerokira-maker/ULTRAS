/**
 * The protagonist's partner (sez. 9.3): somebody from outside the curva, who puts up with it more or less
 * (personalLife.partnerSatisfaction). Numbers and rules: balance career.json `partner` (schemas/peopleBalance.ts).
 * How a couple starts, ends or gets married is told by the events of data/events/partner-life.json.
 */
import { diffDays, type GameDate } from '@/core/date';
import { lotKey } from '@/core/lots';
import { Rng } from '@/core/rng';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { Condition, Effect } from '@/data/schemas/events';
import type { Gender } from '@/data/schemas/people';
import { clamp, lot, round1 } from '@/sim/football/math';
import type { ScopeStrangers } from '@/sim/events/types';
import { generatePersonName } from '@/sim/members/generate';
import { getProtagonist, hasActiveDaspo } from '@/sim/members/people';
import type { PartnerPerson, PersonalLife, Protagonist } from '@/sim/members/types';

type Trouble = keyof GameData['balance']['career']['partner']['strain'];

/** Somebody met today. A lot of seed and date: the engine RNG is not touched. */
export function meetPerson(world: World, data: GameData, gender: Gender): PartnerPerson {
  const seed = Math.floor(lot(world.seed, world.date, lotKey('partner', 'person'), gender) * 0x1_0000_0000);
  return { ...generatePersonName(data, Rng.fromSeed(seed), gender), gender };
}

/** The {woman} and the {man} of an event: which of the two is up to the player. */
export function meetTwo(world: World, data: GameData): ScopeStrangers {
  return { woman: meetPerson(world, data, 'f'), man: meetPerson(world, data, 'm') };
}

export function coupleOf(
  person: PartnerPerson,
  since: GameDate,
  partnerSatisfaction: number,
): Pick<PersonalLife, 'partner' | 'person' | 'since' | 'partnerSatisfaction'> {
  return { partner: 'partner', person: { ...person }, since, partnerSatisfaction };
}

/** Nothing for a single protagonist. */
export function changeSatisfaction(p: Protagonist, delta: number): void {
  const life = p.personalLife;
  if (life.partner !== 'none') life.partnerSatisfaction = round1(clamp(life.partnerSatisfaction + delta, 0, 100));
}

export function strainCouple(data: GameData, p: Protagonist, trouble: Trouble): void {
  changeSatisfaction(p, data.balance.career.partner.strain[trouble]);
}

/** Subscribed once: arrests, DASPO and sentences of the protagonist are felt at home too. */
export function listenForTrouble(ctx: SimContext): void {
  const mine = (memberId: string, trouble: Trouble): void => {
    if (memberId === ctx.world.protagonistId) strainCouple(ctx.data, getProtagonist(ctx.world), trouble);
  };
  ctx.bus.on('law:case', ({ memberId, kind }) => {
    if (kind === 'arrest') mine(memberId, 'arrest');
  });
  ctx.bus.on('law:daspo', ({ memberId }) => mine(memberId, 'daspo'));
  ctx.bus.on('law:verdict', ({ memberId, outcome }) => mine(memberId, outcome));
}

/** A match day of the followed club: he went ('home' / 'away') or he had the day off ('free'). */
export function matchDayForTwo(world: World, data: GameData, p: Protagonist, day: 'home' | 'away' | 'free'): void {
  if (day === 'free' && hasActiveDaspo(p, world.date) && p.status.daspo?.reporting) return;
  changeSatisfaction(p, data.balance.career.partner.match[day]);
}

export function weekForTwo(data: GameData, p: Protagonist): void {
  const { normal, weeklyReturn } = data.balance.career.partner;
  changeSatisfaction(p, (normal - p.personalLife.partnerSatisfaction) * weeklyReturn);
}

/** What the couple does to his morale. */
export function monthForTwo(data: GameData, p: Protagonist): void {
  const { support, burden } = data.balance.career.partner;
  const { partner, partnerSatisfaction } = p.personalLife;
  if (partner === 'none') return;
  const { morale } = p.status;
  if (partnerSatisfaction < burden.below) p.status.morale = round1(clamp(morale + burden.morale, 0, 100));
  else if (partnerSatisfaction >= support.from && morale < support.upTo)
    p.status.morale = round1(Math.min(morale + support.morale, support.upTo));
}

/* ------------------------------------------------------------------ events */

export function partnerCondition(world: World, c: Extract<Condition, { type: 'partner' }>): boolean {
  const { partner, since } = getProtagonist(world).personalLife;
  if ((partner !== 'none') !== c.value) return false;
  if (c.married !== undefined && (partner === 'married') !== c.married) return false;
  return c.minDays === undefined || since === null || diffDays(since, world.date) >= c.minDays;
}

export function applyPartnerEffect(
  world: World,
  data: GameData,
  e: Extract<Effect, { type: 'partner' }>,
  strangers: ScopeStrangers | undefined,
): void {
  const p = getProtagonist(world);
  const life = p.personalLife;
  const cfg = data.balance.career.partner;
  if (e.op === 'start') {
    const person = e.who && strangers?.[e.who];
    if (person && life.partner === 'none') Object.assign(life, coupleOf(person, world.date, cfg.newSatisfaction));
  } else if (e.op === 'marry') {
    if (life.partner !== 'partner') return;
    life.partner = 'married';
    life.since = world.date;
    changeSatisfaction(p, cfg.weddingSatisfaction);
  } else if (life.partner !== 'none') Object.assign(life, { partner: 'none', person: null, since: world.date });
}

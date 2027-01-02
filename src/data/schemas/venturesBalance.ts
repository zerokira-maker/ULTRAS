import { z } from 'zod';
import { VENTURE_IDS } from './ventures';

/**
 * Schema of src/data/balance/ventures.json: the numbers of «Imprese» (sim/ventures), the same for every story.
 * ARRIVAL: the first one on a drawn day, first.min..max after the first day the system sees; then gap days at least after the last;
 *   stuck days after the last even below the level asked. patience: days it waits for a match against an enemy, then the worst
 *   fanbase there is. strangerKm: how far the other fanbase of a story can be. window: days from the offer to the match, for the stories tied to one.
 * WEEK: evenings free from work (over by busyAfter) and matches, less `own` he keeps for himself, within evenings.min..max.
 * MOVE: chance by risk, + attribute * (mean of the attributes of the mode - 10) / 10 - alarm * alarm / 100, within min..max.
 *   cool: alarm that fades with every week. hurry: from that alarm the adversary moves `days` earlier.
 *   A failure raises the alarm (0-100) and costs what the mode says; a success raises it by `done`.
 * FINALE: turns; progress and threat 0-100. A move that works gives full, one that fails `failed` times as much, a key in the
 *   wrong truth `wrong` of progress and more threat. See sim/ventures/finale.ts.
 */
const unit = z.number().min(0).max(1);
const byRisk = <T extends z.ZodType>(s: T) => z.strictObject({ low: s, medium: s, high: s });
const effects = z.strictObject({
  respect: z.number().optional(),
  honour: z.number().optional(),
  heat: z.number().optional(),
  money: z.number().optional(),
});

export const venturesBalanceSchema = z.strictObject({
  arrival: z.strictObject({
    first: z.strictObject({ min: z.number().int().min(1), max: z.number().int().max(30) }),
    gap: z.number().int().min(0),
    stuck: z.number().int().min(0),
    answerDays: z.number().int().min(1),
    window: z.strictObject({ min: z.number().int(), max: z.number().int() }),
    patience: z.number().int().min(0),
    strangerKm: z.number().positive(),
  }),
  evenings: z.strictObject({ min: z.number().int().min(1), max: z.number().int().max(7), own: z.number().int().min(0), busyAfter: z.number().min(0).max(24) }),
  crowd: z.strictObject({ share: unit, min: z.number().int(), max: z.number().int() }),
  move: z.strictObject({
    chance: byRisk(unit),
    attribute: z.number(),
    alarm: z.number(),
    min: unit,
    max: unit,
    failAlarm: byRisk(z.number()),
    done: z.number(),
    cool: z.number(),
    fail: z.strictObject({ calm: effects, hard: effects, offer: effects, stealth: effects }),
  }),
  hurry: z.strictObject({ alarm: z.number(), days: z.number().int().min(0) }),
  /** An adversary he has already beaten is on his guard. */
  legacyAlarm: z.number(),
  finale: z.strictObject({
    turns: z.number().int().min(8).max(10),
    /** Progress that wins, by story: a long one gives more evenings, so more cards, and asks for more. */
    target: z.record(z.enum(VENTURE_IDS), z.number().min(1).max(100)),
    /** Threat below which a victory is a triumph. */
    calm: z.number(),
    /** Progress from which something is saved; a day let go by saves as much with savedCards cards in hand. */
    savedFrom: z.number(),
    savedCards: z.number().int(),
    start: z.strictObject({ count: z.number(), card: z.number(), cardMax: z.number(), threat: z.number(), alarm: z.number() }),
    chance: byRisk(unit),
    attribute: z.number(),
    fear: z.number(),
    gain: z.strictObject({ open: z.number(), card: z.number(), key: z.number() }),
    shield: z.strictObject({ open: z.number(), card: z.number() }),
    time: z.strictObject({ open: z.number(), card: z.number() }),
    /** Worth of an open move made once more, each time. */
    again: unit,
    failed: unit,
    wrong: unit,
    ko: byRisk(z.number()),
    wrongThreat: z.number(),
    reply: z.strictObject({ time: z.number(), threat: z.number() }),
  }),
  refuse: effects,
  drop: effects,
  outcomes: z.strictObject({ triumph: effects, costly: effects, saved: effects, rout: effects }),
  /** Share of more people who knock at the group, for good: for each story won; cap: of one season. */
  pull: z.strictObject({ triumph: z.number(), costly: z.number(), cap: z.number() }),
  /** People who join his group when the curva has no room for the old band. */
  joiners: z.number().int(),
  /** Times the people at home after the loss of Campo Nord. */
  lostGround: unit,
});
export type VenturesBalance = z.infer<typeof venturesBalanceSchema>;

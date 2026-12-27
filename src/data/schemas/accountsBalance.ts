import { z } from 'zod';

/**
 * Schema of src/data/balance/accounts.json: the accounts of a group and the treasurer who steals (sez. 10, 21).
 * Rules in sim/economy/accounts.ts, the same for every group of the curva. Every draw is a lot.
 *
 * RECEIPTS. The material of the month goes in the books on two lines, with a receipt (material) and without one
 *   (noReceipt), and the sum is always the same: a careless treasurer is not a thief.
 *     share without = sloppy.max x (sloppy.below - organization of the treasurer) / sloppy.below, never below 0;
 *                     sloppy.nobody when there is no treasurer
 * THEFT, on `theft.day` of the month, by a treasurer whose hidden honesty is below theft.honestFrom. The others never
 *   steal, whatever happens.
 *     chance       = theft.perPoint x (theft.honestFrom - honesty), at most theft.maxChance
 *     within reach = cash - theft.floor - theft.rentMonths x rent, nothing while rent is owed
 *     amount       = within reach x (theft.share.min .. max), to the nearest theft.round, at most theft.most; below
 *                    theft.least he does not bother
 *   It leaves the cash on the line noReceipt like every other expense: the books always add up.
 *   A warning (event) or a cover-up keeps him from it for warnedDays or scaredDays.
 * VOICES, 0-100: what the members have noticed. A theft adds voices.perTheft + voices.perShare x amount / cash before
 *   it; a month end takes off voices.decay. The player sees the level only (voices.levels).
 *   A mess is talked about too, so that voices alone prove nothing: a month end adds voices.mess.perMonth x share without
 *   / sloppy.max, up to voices.mess.upTo in all. That is below check.npcAt: by itself a mess never makes the others act.
 * THE PROTAGONIST who is the treasurer decides for himself: own.steps euro at a time, within the same reach, once every
 *   own.restDays. The voices rise as for anybody and his hidden honesty goes down by own.honesty. Until
 *   somebody looks into the accounts he can put everything back; the voices stay.
 * CHECK of the accounts: the leader or the vice-leader orders it, never on himself. It takes check.days, one every
 *   check.pauseDays, and costs check.cohesion.
 *     found = check.base + check.perVoice x voices / 100 + check.skill x (organization + moneyManagement - 20) / 20 of
 *             who runs it, within check.min and check.max; 0 when nobody has taken anything
 *   Nothing found: the answer is the same for a careless treasurer and for a lucky thief, the voices go down by
 *   check.dropped and the treasurer takes it badly (check.relation, with who ordered it).
 *   When it is not up to the protagonist, or it is about him, it starts by itself on check.npcDay once the voices reach
 *   check.npcAt; the vice-leader, the leader or somebody of the board runs it.
 * FOUND OUT, the leader decides (event acc-found, effect `accounts`), changes in settle.<what>:
 *     expel     out of the group, and the money with him
 *     repay     no longer treasurer, and never again in this group; repay.now of it at once, the rest in repay.months rates on the first of the month.
 *               At each rate, chance repay.quit: he leaves with what is left
 *     silence   he stays where he is, scared. Every month, chance silence.leak, for silence.months: it comes out, and
 *               who kept quiet pays for it (settle.leak, settle.coverer)
 *   A leader who is not the protagonist: silence for a friend (relation from npc.friend) if he is not honest himself;
 *   repay up to npc.small euro or from a relation of npc.repay; expel otherwise.
 *   The protagonist found out answers first (event acc-caught): gives everything back at once, leaves it to the leader,
 *   or denies and the board votes (sim/career/discipline.ts) with misconduct own.misconduct.base + per100 x euro / 100, at
 *   most own.misconduct.most: the more he took, the harder to believe. In any case settle.shame.
 */
const num = z.number();
const share = z.number().min(0).max(1);
const euro = z.number().min(0);
const days = z.number().int().min(1);
const dayOfMonth = z.number().int().min(1).max(28);

export const VOICE_LEVELS = ['none', 'some', 'many'] as const;
export type VoiceLevel = (typeof VOICE_LEVELS)[number];

/** What an event does with the accounts of the protagonist's group (effect `accounts`). */
export const ACCOUNTS_OPS = ['check', 'warn', 'voices', 'take', 'expel', 'repay', 'silence', 'payBack', 'submit', 'deny'] as const;
export type AccountsOp = (typeof ACCOUNTS_OPS)[number];

const change = z.object({ cohesion: num.default(0), morale: num.default(0), respect: num.default(0), publicImage: num.default(0) });

export const accountsBalanceSchema = z.object({
  sloppy: z.object({ below: z.number().int().min(1).max(20), max: share, nobody: share }),
  theft: z
    .object({
      day: dayOfMonth,
      /** 1-20: from this hidden honesty on, never. */
      honestFrom: z.number().int().min(1).max(20),
      perPoint: share,
      maxChance: share,
      floor: euro,
      rentMonths: z.number().min(0),
      share: z.object({ min: share, max: share }),
      round: z.number().positive(),
      least: euro,
      most: euro,
      warnedDays: days,
      scaredDays: days,
    })
    .refine((t) => t.share.min <= t.share.max && t.least <= t.most, 'min must not exceed max'),
  voices: z.object({
    perTheft: euro,
    perShare: euro,
    decay: euro,
    mess: z.object({ perMonth: euro, upTo: euro }),
    levels: z.object({ some: num, many: num }),
  }),
  own: z.object({
    steps: z.array(z.number().positive()).min(1),
    restDays: days,
    honesty: z.number().min(0),
    misconduct: z.object({ base: z.number().min(0), per100: z.number().min(0), most: z.number().min(0) }),
  }),
  check: z.object({
    days,
    pauseDays: days,
    cohesion: z.number().max(0),
    base: share,
    perVoice: num,
    skill: num,
    min: share,
    max: share,
    dropped: euro,
    relation: z.number().max(0),
    npcDay: dayOfMonth,
    npcAt: num,
    /** Months of the books the check, and the screen, look at. */
    months: z.number().int().min(1),
  }),
  repay: z.object({ now: share, months: z.number().int().min(1), quit: share }),
  silence: z.object({ leak: share, months: z.number().int().min(1) }),
  npc: z.object({ friend: num, repay: num, small: euro }),
  settle: z.object({
    expel: change,
    repay: change,
    silence: change,
    leak: change,
    /** Relation of who decides with the treasurer. */
    relation: z.object({ repay: num, silence: num }),
    /** Who kept quiet, when it comes out: his own respect, and misconduct if he is the protagonist. */
    coverer: z.object({ respect: num, misconduct: z.number().min(0) }),
    /** The protagonist found out: his respect. */
    shame: num,
  }),
});
export type AccountsBalance = z.infer<typeof accountsBalanceSchema>;

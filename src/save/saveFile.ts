/**
 * Save file envelope + parsing pipeline used by every load path
 * (IndexedDB slots, autosave, file import): format check -> version check -> validate.
 */
import { z } from 'zod';
import type { World } from '@/core/world';
import { INTERRUPT_REASONS } from '@/core/interrupts';
import { gameDateSchema } from '@/data/schemas/common';
import { autosaveFrequencySchema } from '@/data/schemas/balance';
import { HQ_LEVELS } from '@/data/schemas/hqBalance';
import { MERCH } from '@/data/schemas/merchBalance';
import { CURRENT_SAVE_VERSION, isOldSave, SAVE_FORMAT } from './version';

export interface SaveFile {
  format: typeof SAVE_FORMAT;
  version: number;
  world: World;
}

export class SaveFormatError extends Error {
  constructor(
    public readonly errorKey: string,
    message: string,
  ) {
    super(message);
    this.name = 'SaveFormatError';
  }
}

const envelopeSchema = z.object({
  format: z.literal(SAVE_FORMAT),
  version: z.number().int().min(0),
  world: z.record(z.string(), z.unknown()),
});

const uint32 = z.number().int().min(0).max(0xffffffff);
const ledgerLines = z.record(z.string(), z.number());
const shortfall = z.looseObject({ memberId: z.string(), name: z.string(), amount: z.number().min(0), lastOn: gameDateSchema });
const merchPieces = z.record(z.enum(MERCH), z.number().min(0));

/**
 * Structural check of the engine fields. Loose: unknown fields
 * are kept. Domain phases may add checks for their own top-level fields.
 */
const worldCoreSchema = z
  .looseObject({
    seed: uint32,
    rngState: z.tuple([uint32, uint32, uint32, uint32]),
    date: gameDateSchema,
    season: z.number().int(),
    nextId: z.number().int().min(1),
    inbox: z.array(z.looseObject({ id: z.string(), date: gameDateSchema, kind: z.string() })),
    agenda: z.array(z.looseObject({ id: z.string(), date: gameDateSchema, kind: z.string() })),
    settings: z.looseObject({
      interrupts: z.record(z.enum(INTERRUPT_REASONS), z.boolean()),
      autosave: autosaveFrequencySchema,
    }),
    // v2 (M1): football world.
    followedClubId: z.string().min(1),
    clubs: z.record(
      z.string(),
      z.looseObject({ id: z.string(), leagueId: z.string(), strength: z.number() }),
    ),
    footballers: z.record(z.string(), z.looseObject({ id: z.string(), clubId: z.string() })),
    football: z.looseObject({
      season: z.number().int(),
      leagues: z.array(z.looseObject({ leagueId: z.string(), tables: z.array(z.unknown()) })),
      cup: z.looseObject({ rounds: z.array(z.unknown()) }),
      playoffs: z.array(z.unknown()),
      history: z.array(z.unknown()),
    }),
    // v3 (M2): people, news, flags, events, text memory.
    members: z.record(
      z.string(),
      z.looseObject({
        id: z.string(),
        roles: z.array(z.string()),
        // v17 (M8): the register of the protagonist's money.
        purse: z
          .looseObject({
            months: z.array(z.looseObject({ month: z.string(), lines: ledgerLines })),
            seasons: z.array(z.looseObject({ season: z.number().int(), lines: ledgerLines })),
            jobs: z.array(gameDateSchema),
            settled: z.array(z.string()),
          })
          .optional(),
      }),
    ),
    protagonistId: z.string().min(1),
    groups: z.record(
      z.string(),
      z.looseObject({
        id: z.string(),
        memberIds: z.array(z.string()),
        // v12 (M8): the books of the group.
        ledger: z.array(z.looseObject({ month: z.string(), lines: ledgerLines, legal: ledgerLines })),
        ledgerSeasons: z.array(z.looseObject({ season: z.number().int(), lines: ledgerLines, legal: ledgerLines })),
        // v13 (M8): the place of the group.
        hq: z.looseObject({ level: z.enum(HQ_LEVELS), owed: z.number() }).nullable(),
        hqChangedOn: gameDateSchema.nullable(),
        hqRefusedOn: gameDateSchema.nullable(),
        // v14 (M8): the wear of its flags, drums and megaphones.
        wear: z.looseObject({ megaphone: z.number(), drum: z.number(), flag: z.number() }),
        equipmentToldOn: gameDateSchema.nullable(),
        // v15 (M8): merchandise, collections and parties.
        merch: z.looseObject({
          stock: merchPieces,
          old: merchPieces,
          sold: merchPieces,
          appetite: merchPieces,
          orders: z.array(z.looseObject({ type: z.enum(MERCH), pieces: z.number().int(), arrivesOn: gameDateSchema })),
        }),
        fundraising: z.looseObject({
          collectionOn: gameDateSchema.nullable(),
          partyOn: gameDateSchema.nullable(),
          partyFlop: z.boolean(),
          party: z.looseObject({ date: gameDateSchema, boost: z.number() }).nullable(),
        }),
        // v16 (M8): the accounts and what is missing.
        accounts: z.looseObject({
          voices: z.number().min(0).max(100),
          taken: z.array(shortfall),
          scared: z.looseObject({ memberId: z.string(), until: gameDateSchema }).nullable(),
          check: z.looseObject({ byId: z.string(), dueOn: gameDateSchema }).nullable(),
          lastCheck: z.looseObject({ on: gameDateSchema, byId: z.string(), noReceipt: z.number(), outcome: z.enum(['nothing', 'found', 'kept']) }).nullable(),
          caught: shortfall.nullable(),
          repaying: z.array(z.looseObject({ memberId: z.string(), name: z.string(), left: z.number(), rate: z.number(), since: gameDateSchema })),
          covered: z.array(shortfall.extend({ byId: z.string(), since: gameDateSchema })),
          barred: z.array(z.string()),
        }),
      }),
    ),
    news: z.array(z.looseObject({ id: z.string(), date: gameDateSchema })),
    flags: z.record(z.string(), z.number()),
    events: z.looseObject({
      history: z.record(z.string(), z.unknown()),
      pending: z.array(z.unknown()),
      scheduled: z.array(z.unknown()),
    }),
    textMemory: z.record(z.string(), z.array(z.number())),
    // v4 (M3): sparse relations, factions, fanbases (treasury moved into groups).
    relations: z.record(z.string(), z.looseObject({ value: z.number() })),
    factions: z.record(
      z.string(),
      z.looseObject({ id: z.string(), groupId: z.string(), memberIds: z.array(z.string()) }),
    ),
    fanbases: z.record(
      z.string(),
      z.looseObject({
        clubId: z.string(),
        groupIds: z.array(z.string()),
        aggregateGroups: z.array(z.unknown()),
      }),
    ),
    // v5 (M4a): live match and followed-club match reports.
    liveMatch: z
      .looseObject({ matchId: z.string(), period: z.string(), rng: z.array(uint32).length(4) })
      .nullable(),
    matchReports: z.array(z.looseObject({ matchId: z.string(), events: z.array(z.unknown()) })),
    // v6 (M4b): match plans and chant knowledge.
    matchdayPlans: z.record(z.string(), z.looseObject({ matchId: z.string(), settled: z.boolean() })),
    chantKnowledge: z.record(z.string(), z.number()),
    // v8 (M7): media and social.
    media: z.looseObject({
      social: z.record(z.string(), z.looseObject({ followers: z.number() })),
      posts: z.array(z.unknown()),
      statements: z.array(z.unknown()),
    }),
    // v9 (M7): trials and security of the group.
    law: z.looseObject({
      trials: z.array(z.looseObject({ id: z.string(), memberId: z.string(), nextOn: gameDateSchema })),
      security: z.looseObject({ suspicion: z.number(), expelled: z.array(z.unknown()) }),
    }),
    // v18 (M8): measures of the government.
    politics: z.looseObject({ measures: z.array(z.looseObject({ id: z.string(), from: gameDateSchema, until: gameDateSchema })), past: z.array(z.unknown()), facts: z.array(z.unknown()), tension: z.number() }),
  })
  .refine((w) => w.protagonistId in w.members, { message: 'protagonistId not in members' })
  .refine((w) => w.members[w.protagonistId]?.purse, { message: 'the protagonist has no purse' });

export function createSaveFile(world: World): SaveFile {
  return { format: SAVE_FORMAT, version: CURRENT_SAVE_VERSION, world };
}

/** Accepts any parsed JSON / stored object of the current version. Throws SaveFormatError. */
export function parseSaveFile(input: unknown): SaveFile {
  const envelope = envelopeSchema.safeParse(input);
  if (!envelope.success) {
    throw new SaveFormatError('error.save.invalid', `Not an ULTRAS save: ${envelope.error.message}`);
  }
  const { version, world } = envelope.data;
  if (version !== CURRENT_SAVE_VERSION) {
    throw new SaveFormatError(
      isOldSave({ version }) ? 'error.save.versionTooOld' : 'error.save.versionTooNew',
      `Save version ${version}, supported ${CURRENT_SAVE_VERSION}`,
    );
  }
  const check = worldCoreSchema.safeParse(world);
  if (!check.success) {
    throw new SaveFormatError('error.save.invalid', `Corrupted save: ${check.error.message}`);
  }
  return { format: SAVE_FORMAT, version, world: world as unknown as World };
}

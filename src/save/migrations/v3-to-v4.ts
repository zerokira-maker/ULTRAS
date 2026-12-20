import { getGameData } from '@/data';
import { Rng } from '@/core/rng';
import type { World } from '@/core/world';
import { addGroupToFanbase, ensureFanbase } from '@/sim/curva/create';
import { CURVA_REGEN_FLAG, regenerateLegacyCurva } from '@/sim/curva/generate';
import { computeHegemon, refreshFanbaseAggregate } from '@/sim/curva/hegemony';
import { deriveGroupIdeology } from '@/sim/ideology/group';
import { axisPosition } from '@/sim/ideology/math';
import { drawIdeology, initialAttachment } from '@/sim/members/generate';
import { pairKey, type RelationEdge } from '@/sim/members/relations';
import type { RawWorld, SaveMigration } from './types';

/** Salt of the migration stream (NPC ideologies). The main RNG state is untouched. */
const MIGRATION_SALT = 0x3e3_0004;

type Loose = Record<string, unknown> & { [k: string]: any }; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * v3 (M2) -> v4 (M3). Pure and deterministic (seeded stream from world.seed):
 *   - Member.relations -> world.relations (sparse pair map, first side wins);
 *   - ideology + ideologyDrift on every member (protagonist keeps his; NPCs drawn
 *     around apolitical), attachment, life, historic, leftOn; protagonist knowledge,
 *     career.proposals/splitOffer/votes;
 *   - world.treasury -> Group.treasury of the protagonist's (affiliated) group
 *     (other groups: balance economy.startingTreasury), Group.legalFund and the other
 *     M3 group fields; group ideology derived from the members;
 *   - world.factions, world.fanbases (followed curva with the existing groups,
 *     empty fanbases for the other clubs), hegemony;
 *   - world.flags[CURVA_REGEN_FLAG] = 1 and regenerateLegacyCurva() hook (Sonnet:
 *     full curva generation for old saves).
 * Idempotent on already-v4-shaped data (the v2 -> v3 step generates with current code).
 */
export const v3ToV4: SaveMigration = {
  from: 3,
  description: 'Sparse relations, member ideology, group treasury, factions and fanbases',
  migrate(raw: RawWorld): RawWorld {
    const data = getGameData();
    const w = structuredClone(raw) as Loose;
    const rng = Rng.fromSeed(((w.seed as number) ^ MIGRATION_SALT) >>> 0);
    const members = w.members as Record<string, Loose>;

    const relations: Record<string, RelationEdge> = (w.relations as Record<string, RelationEdge>) ?? {};
    for (const [id, m] of Object.entries(members)) {
      const old = m.relations as Record<string, number> | undefined;
      if (old) {
        for (const [other, value] of Object.entries(old)) {
          if (value === 0 || !members[other] || other === id) continue;
          relations[pairKey(id, other)] ??= { value };
        }
      }
      delete m.relations;
    }
    w.relations = relations;

    const defaultLean = { position: 0, intensity: data.balance.ideology.members.defaultIntensity };
    for (const m of Object.values(members)) {
      m.ideology ??= drawIdeology(data, rng, defaultLean);
      m.ideologyDrift ??= 0;
      m.life ??= { married: false, children: 0, workAway: false, illUntil: null };
      m.historic ??= false;
      m.leftOn ??= null;
      m.status.attachment ??= initialAttachment(data, m.attributes.loyalty as number);
    }
    const p = members[w.protagonistId as string] as Loose;
    p.knowledge ??= {};
    p.career.proposals ??= [];
    p.career.splitOffer ??= null;
    p.career.votes ??= [];

    const legacyTreasury =
      typeof w.treasury === 'number' ? (w.treasury as number) : data.balance.economy.startingTreasury;
    delete w.treasury;
    w.factions ??= {};
    w.fanbases ??= {};
    const world = w as unknown as World;
    const affiliated = (p.groupId as string | null) ?? (p.career.affiliatedGroupId as string | null);
    for (const g of Object.values(w.groups as Record<string, Loose>)) {
      const fresh = g.ideology === undefined;
      g.baseMembers ??= 0;
      g.treasury ??= g.id === affiliated ? legacyTreasury : data.balance.economy.startingTreasury;
      g.legalFund ??= data.balance.economy.startingLegalFund;
      g.ideology ??= { axis: 'apolitical', intensity: 0 };
      g.ideologyPosition ??= axisPosition(g.ideology.axis);
      g.ideologyPush ??= { position: 0, intensity: 0, lastOn: null };
      g.factionIds ??= [];
      g.factionTension ??= 0;
      g.cohesionTerms ??= null;
      g.splitFrom ??= null;
      g.lastSplitOn ??= null;
      g.lastAssemblyOn ??= null;
      g.dissolvedOn ??= null;
      if (fresh) deriveGroupIdeology(world, data, world.groups[g.id as string]!, { resetHistory: true });
      addGroupToFanbase(world, data, g.clubId as string, g.id as string);
    }
    for (const club of data.world.clubs.clubs) ensureFanbase(world, club.id);
    const fb = world.fanbases[world.followedClubId];
    if (fb && fb.hegemonGroupId === null)
      fb.hegemonGroupId = computeHegemon(world, data, world.followedClubId);
    for (const clubId of Object.keys(world.fanbases)) refreshFanbaseAggregate(world, clubId);

    world.flags[CURVA_REGEN_FLAG] = 1;
    regenerateLegacyCurva(world, data);
    return world as unknown as RawWorld;
  },
};

/**
 * Consequences of a clash (sez. 18.4). One row of balance clashes.outcomes per resolution;
 * the protagonist's stance multiplies his own risks (clashes.stances).
 *
 *   applyClash(ctx, input, rng) -> { record, illegalLoot }
 *     group: respect, reputation, public image, cohesion, heat; members: morale
 *     (losses are smaller for those who were not there, and for a hopeless fight)
 *     participants: injuries (injuryUntil), stops / arrests (sim/law/justice.ts), heat
 *     protagonist: stance effects (respect, relations, injury, arrest); a low physical
 *     condition raises his injury and arrest risks (sim/career/condition.ts)
 *     material: clash items used up; carried material lost; the pezza (captured by them)
 *     loot: legal material kept at once; illegal items returned for the keep/discard choice
 *     honour: how it was fought, for our group and for the one that leads them (sim/group/honour.ts)
 *     their pezza taken (trophy, worth half in an unequal fight), rivalry change (sim/rivals), questore incident (sim/law)
 *   finalizeClash(ctx, record)  history + 'clash:resolved' (after the loot choice, if any)
 *
 * Text keys (content agent; params {opponent} {place} {injured} {arrested} {group} {holder}):
 *   inbox.clash.result.<resolution>.{title|body}     news.clash.<resolution>.{title|body} (fights)
 *   inbox.clash.pezzaLost.{title|body}  inbox.clash.pezzaTaken.{title|body}
 *   news.clash.pezzaLost / news.clash.pezzaTaken     clash.place.<place>
 * Flags: clash.today (1 on the day of a fight), clash.outflow (and it was after the match), clash.pezzaLost (set until an event clears it).
 */
import { burnTrophy, setFire } from '@/sim/banners/burn';
import { recordTheft } from '@/sim/banners/store';
import { protagonistDecidesBanners } from '@/sim/banners/who';
import { curvaGroups } from '@/sim/curva/queries';
import { protagonistGroupId } from '@/sim/group/queries';
import { addDays } from '@/core/date';
import { pushMessage } from '@/core/inbox';
import type { Rng } from '@/core/rng';
import type { SimContext } from '@/core/system';
import { resolveText } from '@/core/text';
import type { ClashResolution } from '@/data/schemas/clashesBalance';
import type { HonourKind } from '@/data/schemas/honourBalance';
import type { RivalryEventKind } from '@/data/schemas/rivalsBalance';
import { clashCauseParams, clashRiskFactor, injureProtagonist, tellInjury } from '@/sim/career/condition';
import { clubDef } from '@/sim/football/defs';
import { clamp, round1 } from '@/sim/football/math';
import { addItems, findItem, hasUse, removeItems } from '@/sim/group/inventory';
import { changeHonour, clashHonour, isUnequal, leadingGroup } from '@/sim/group/honour';
import type { Group } from '@/sim/group/types';
import { addGroupHeat, addMemberHeat, noteIncident } from '@/sim/law/heat';
import { arrestMember, stopMember, type Roll } from '@/sim/law/justice';
import { pushNews } from '@/sim/media/news';
import { getProtagonist } from '@/sim/members/people';
import { changeRelation } from '@/sim/members/relations';
import type { Member } from '@/sim/members/types';
import { changeRivalry } from '@/sim/rivals/relations';
import type { SidePowers } from './power';
import type { ClashContext, ClashGroupChoice, ClashPhaseResult, ClashRecord, ClashStance, LootEntry, ProtagonistClashResult } from './types';

const INBOX = ['inbox', 'clash'].join('.');
const NEWS = ['news', 'clash'].join('.');

const FIGHTS = new Set<ClashResolution>(['decisiveWin', 'win', 'draw', 'defeat', 'flight', 'police']);

export function isFight(r: ClashResolution): boolean {
  return FIGHTS.has(r);
}

const RIVALRY_KIND: Partial<Record<ClashResolution, RivalryEventKind>> = {
  decisiveWin: 'clashWon',
  win: 'clashWon',
  draw: 'clashDraw',
  police: 'clashDraw',
  defeat: 'clashLost',
  flight: 'clashLost',
  negotiated: 'truce',
};

export interface ApplyClashInput {
  id: string;
  context: ClashContext;
  groupChoice: ClashGroupChoice;
  resolution: ClashResolution;
  /** null when there was no fight. */
  powers: SidePowers | null;
  odds: number;
  /** Protagonist's stance when he took part (null: not there, or no fight). */
  stance: ClashStance | null;
  phases?: ClashPhaseResult[];
}

export interface ApplyClashResult {
  record: ClashRecord;
  /** Illegal items taken, waiting for keep / discard. */
  illegalLoot: LootEntry[];
}

const add = (list: LootEntry[], type: string, quantity: number): void => {
  if (quantity <= 0) return;
  const e = list.find((x) => x.type === type);
  if (e) e.quantity += quantity;
  else list.push({ type, quantity });
};

/** Text params naming the allies; `help` is the sentence to add, empty when there is nothing to say. */
export function helpParams(ctx: SimContext, context: ClashContext, kind: 'offer' | 'coming' | 'came' | null) {
  const allies = context.allies ?? [];
  return {
    help: kind && allies.length > 0 ? `$t(inbox.clash.help.${kind})` : '',
    allies: allies.map((a) => clubName(ctx, a.clubId)).join(', '),
    allyNumbers: allies.reduce((n, a) => n + a.numbers, 0),
  };
}

export function clubName(ctx: SimContext, clubId: string): string {
  return clubDef(ctx.data, clubId).name;
}

/** Largest aggregate / detailed group of a fanbase that still holds its pezza. */
function pezzaHolderOf(ctx: SimContext, clubId: string): { id: string; name: string } | null {
  const fb = ctx.world.fanbases[clubId];
  let best: { id: string; name: string; size: number } | null = null;
  for (const g of fb?.aggregateGroups ?? [])
    if (g.bannerHeld && (!best || g.size > best.size)) best = { id: g.id, name: g.name, size: g.size };
  return best;
}

/** The group that would take ours: the one that leads that curva, with or without a pezza of its own. */
function topGroupOf(ctx: SimContext, clubId: string): { id: string; name: string } | null {
  const groups = curvaGroups(ctx.world, clubId);
  return groups.find((g) => g.id === ctx.world.fanbases[clubId]?.hegemonGroupId) ?? groups[0] ?? null;
}

export function applyClash(ctx: SimContext, input: ApplyClashInput, rng: Rng): ApplyClashResult {
  const { world, data } = ctx;
  const cfg = data.balance.clashes;
  const { context, resolution } = input;
  const group = world.groups[context.groupId] as Group;
  const fx = cfg.outcomes[resolution];
  const fight = isFight(resolution);
  const roll: Roll = () => rng.float();
  const params = {
    opponent: clubName(ctx, context.opponentClubId),
    place: `$t(clash.place.${context.place})`,
    group: group.name,
  };

  // Group stats and morale.
  const s = group.stats;
  // Nobody holds it against a group that loses a fight it could hardly win.
  const hopeless = fight && input.odds < cfg.hopeless.odds;
  const loss = (delta: number): number => (hopeless && delta < 0 ? delta * cfg.hopeless.lossFactor : delta);
  s.respect = round1(clamp(s.respect + loss(fx.respect), 0, 100));
  s.reputation = round1(clamp(s.reputation + loss(fx.reputation), 0, 100));
  s.publicImage = round1(clamp(s.publicImage + fx.publicImage, 0, 100));
  s.cohesion = round1(clamp(s.cohesion + loss(fx.cohesion), 0, 100));
  let heat = fx.groupHeat + (fight && input.groupChoice === 'ambush' ? cfg.choices.ambushHeat : 0);

  // Participants: injuries, stops, arrests, heat. Base members only count.
  const participants: Member[] = fight ? (input.powers?.participants ?? []) : [];
  // A fight gone wrong weighs less on those who only heard of it; no fight is everyone's choice.
  const present = new Set(participants.map((m) => m.id));
  if (context.protagonistPresent && input.stance) present.add(world.protagonistId);
  for (const id of group.memberIds) {
    const m = world.members[id];
    if (!m) continue;
    const share = fight && fx.morale < 0 && !present.has(id) ? cfg.bystanderMoraleShare : 1;
    m.status.morale = round1(clamp(m.status.morale + fx.morale * share, 0, 100));
  }
  const injuredIds: string[] = [];
  const arrestedIds: string[] = [];
  let stopped = 0;
  for (const m of participants) {
    addMemberHeat(m, fx.memberHeat);
    if (rng.float() < fx.injury) {
      const until = addDays(world.date, rng.int(cfg.injuryDays.min, cfg.injuryDays.max));
      if (m.status.injuryUntil === null || m.status.injuryUntil < until) m.status.injuryUntil = until;
      injuredIds.push(m.id);
    }
    const u = rng.float();
    if (u < fx.arrest) {
      arrestMember(ctx, m.id, roll);
      arrestedIds.push(m.id);
    } else if (u < fx.arrest + fx.stop) {
      stopMember(ctx, m.id, roll);
      stopped += 1;
    }
  }
  const crowd = fight ? Math.max(0, (input.powers?.ownProfile.numbers ?? 0) - participants.length) : 0;
  const injured = injuredIds.length + Math.round(crowd * fx.injury);
  const arrested = arrestedIds.length + Math.round(crowd * fx.arrest);
  stopped += Math.round(crowd * fx.stop);

  // Protagonist.
  let protagonist: ProtagonistClashResult | null = null;
  if (context.protagonistPresent && input.stance) {
    protagonist = protagonistEffects(ctx, input, participants, fight, rng);
  }

  // Clash items used up, carried material lost.
  const lost: LootEntry[] = [];
  if (fight) {
    for (const id of Object.keys(context.items).sort()) {
      const item = findItem(group, id);
      if (!item || !hasUse(data, item.type, 'clash')) continue;
      const n = removeItems(group, id, context.items[id] ?? 0);
      heat += item.heatOnUse * n;
    }
    if (rng.float() < fx.materialLoss) {
      for (const id of Object.keys(context.items).sort()) {
        const item = findItem(group, id);
        if (!item) continue;
        const n = removeItems(group, id, rng.int(1, Math.max(1, Math.min(item.quantity, context.items[id] ?? 0))));
        add(lost, item.type, n);
      }
    }
  }
  addGroupHeat(group, heat);

  const honour = fight ? honourOfClash(ctx, input, group) : null;

  // Our pezza.
  let pezzaLost = false;
  if (fight && context.pezzaPresent && group.historicBanner.state === 'held' && rng.float() < fx.pezzaLoss) {
    pezzaLost = true;
    const theirs = topGroupOf(ctx, context.opponentClubId);
    const holder = { clubId: context.opponentClubId, groupId: theirs?.id ?? null, groupName: theirs?.name ?? params.opponent };
    group.historicBanner = { state: 'lost', holder, since: world.date };
    changeRivalry(world, data, world.followedClubId, context.opponentClubId, 'bannerStolen');
    // They burn it: the group ends with the day (sim/banners/end.ts).
    setFire(
      ctx,
      recordTheft(world, data, {
        byClubId: holder.clubId,
        byGroupId: holder.groupId,
        byName: holder.groupName,
        fromClubId: group.clubId,
        fromGroupId: group.id,
        fromName: group.name,
        burnedOn: null,
      }),
    );
    const pp = { ...params, holder: holder.groupName };
    pushMessage(ctx, { kind: 'info', titleKey: `${INBOX}.pezzaLost.title`, bodyKey: `${INBOX}.pezzaLost.body`, params: pp, important: true });
    pushNews(ctx, { key: `${NEWS}.pezzaLost`, params: pp, scope: 'national', important: true, clubIds: [context.opponentClubId] });
  }

  // Loot and their pezza.
  const loot: LootEntry[] = [];
  const illegalLoot: LootEntry[] = [];
  if (fight && fx.loot > 0 && rng.float() < fx.loot) {
    const types = Object.entries(data.balance.items.types).filter(([, t]) => t.lootWeight > 0);
    if (types.length > 0) {
      const kinds = rng.int(1, 2);
      for (let i = 0; i < kinds; i++) {
        const [type, def] = rng.weighted(types, ([, t]) => t.lootWeight);
        const q = rng.int(cfg.loot.minQuantity, cfg.loot.maxQuantity);
        if (def.illegal) add(illegalLoot, type, q);
        else {
          addItems(data, group, type, q);
          add(loot, type, q);
        }
      }
    }
  }
  let pezzaTaken = false;
  if (fight && fx.pezzaCapture > 0 && rng.float() < fx.pezzaCapture) {
    const theirs = pezzaHolderOf(ctx, context.opponentClubId);
    const agg = theirs ? world.fanbases[context.opponentClubId]?.aggregateGroups.find((g) => g.id === theirs.id) : undefined;
    if (theirs && agg) {
      pezzaTaken = true;
      const worth = isUnequal(honour?.kind ?? null) ? data.balance.honour.clash.pezzaShare : 1;
      agg.bannerHeld = false;
      s.respect = round1(clamp(s.respect + cfg.pezza.captureRespect * worth, 0, 100));
      s.reputation = round1(clamp(s.reputation + cfg.pezza.captureReputation * worth, 0, 100));
      changeRivalry(world, data, world.followedClubId, context.opponentClubId, 'bannerStolen');
      const theft = recordTheft(world, data, {
        byClubId: group.clubId,
        byGroupId: group.id,
        byName: group.name,
        fromClubId: context.opponentClubId,
        fromGroupId: theirs.id,
        fromName: theirs.name,
        burnedOn: null,
      });
      // Only the protagonist's group keeps one: the others burn it at once.
      if (group.id === protagonistGroupId(world)) {
        const pp = { ...params, holder: theirs.name };
        group.capturedBanners.push({ fromClubId: context.opponentClubId, fromGroupId: theirs.id, groupName: theirs.name, capturedOn: world.date });
        const body = protagonistDecidesBanners(world, data) ? 'bodyYou' : 'body';
        pushMessage(ctx, { kind: 'info', titleKey: `${INBOX}.pezzaTaken.title`, bodyKey: `${INBOX}.pezzaTaken.${body}`, params: pp, important: true });
        pushNews(ctx, { key: `${NEWS}.pezzaTaken`, params: pp, scope: 'national', important: true, clubIds: [context.opponentClubId] });
      } else burnTrophy(ctx, theft, null);
    }
  }

  // Rivalry, questore.
  const kind = RIVALRY_KIND[resolution];
  const rivalryDelta = kind ? changeRivalry(world, data, world.followedClubId, context.opponentClubId, kind, fight ? fx.rivalry : 1) : 0;
  if (fx.incident > 0) noteIncident(world, data, fx.incident);
  if (fight) world.flags['clash.today'] = 1;
  if (fight && context.place === 'outflow') world.flags['clash.outflow'] = 1;

  // Result message and news.
  const came = fight && (input.groupChoice === 'reinforcements' || context.joint) ? 'came' : null;
  const resultParams = { ...params, injured, arrested, ...helpParams(ctx, context, came) };
  const text = { world, data, rng };
  pushMessage(ctx, {
    kind: 'info',
    titleKey: resolveText(text, `${INBOX}.result.${resolution}.title`),
    bodyKey: resolveText(text, `${INBOX}.result.${resolution}.body`),
    params: resultParams,
    important: fight,
    // The screen reads from the record how it went (sim/clashes/story.ts).
    ...(fight ? { refId: input.id } : {}),
  });
  // After the result, so that it reads as what came of it.
  if (protagonist?.injuredUntil) tellInjury(ctx, { key: 'clash', params: clashCauseParams(data, context) });
  if (fight) pushNews(ctx, { key: `${NEWS}.${resolution}`, params: resultParams });

  const record: ClashRecord = {
    id: input.id,
    date: world.date,
    context: structuredClone(context),
    groupChoice: input.groupChoice,
    resolution,
    ownPower: round1(input.powers?.own ?? 0),
    opponentPower: round1(input.powers?.opponent ?? 0),
    odds: Math.round(input.odds * 100) / 100,
    injured,
    stopped,
    arrested,
    injuredIds,
    arrestedIds,
    protagonist,
    lost,
    loot,
    lootDiscarded: [],
    pezzaLost,
    pezzaTaken,
    respect: fx.respect,
    reputation: fx.reputation,
    heat: round1(heat),
    rivalryDelta,
    ...(input.phases ? { phases: input.phases } : {}),
    ...(honour ? { honour } : {}),
  };
  return { record, illegalLoot };
}

/** How each side has fought. The police end it before anybody can say; the others pay as we do, in the group that leads them. */
function honourOfClash({ world, data }: SimContext, input: ApplyClashInput, group: Group): { kind: HonourKind; delta: number } | null {
  const { context, resolution, powers } = input;
  if (resolution === 'police' || !powers) return null;
  const own = powers.ownProfile.numbers;
  const their = powers.opponentProfile.numbers;
  const won = resolution === 'win' || resolution === 'decisiveWin';
  const theirs = clashHonour(data, { numbers: their, against: own, ambush: context.ambushed, won: resolution === 'defeat' || resolution === 'flight', fled: resolution === 'decisiveWin' });
  const them = leadingGroup(world, context.opponentClubId);
  if (theirs && them) changeHonour(world, data, them, theirs, { clubId: group.clubId });
  const kind = clashHonour(data, { numbers: own, against: their, ambush: input.groupChoice === 'ambush', won, fled: resolution === 'flight' });
  return kind && { kind, delta: changeHonour(world, data, group, kind, { clubId: context.opponentClubId }) };
}

function protagonistEffects(
  ctx: SimContext,
  input: ApplyClashInput,
  participants: Member[],
  fight: boolean,
  rng: Rng,
): ProtagonistClashResult {
  const { world, data } = ctx;
  const cfg = data.balance.clashes;
  const stance = input.stance as ClashStance;
  const st = cfg.stances[stance];
  const fx = cfg.outcomes[input.resolution];
  const p = getProtagonist(world);
  const res: ProtagonistClashResult = { stance, injuredUntil: null, stopped: false, arrested: false, daspoMonths: null, respect: 0 };
  const respect = fx.respect + (fight ? st.respect : 0);
  p.status.respect = round1(clamp(p.status.respect + respect, 0, 100));
  res.respect = respect;
  if (!fight) return res;
  addMemberHeat(p, fx.memberHeat * st.arrest);
  // As fit as he came to the fight: what it costs him does not weigh on the arrest too.
  const worse = clashRiskFactor(data, p);
  if (rng.float() < clamp(fx.injury * st.injury * worse, 0, 1)) {
    const days = rng.int(cfg.injuryDays.min, cfg.injuryDays.max);
    injureProtagonist(world, data, days, { key: 'clash', params: clashCauseParams(data, input.context) });
    res.injuredUntil = p.status.injuryUntil;
  }
  const u = rng.float();
  const roll: Roll = () => rng.float();
  if (u < clamp(fx.arrest * st.arrest * worse, 0, 1)) {
    res.arrested = true;
    res.daspoMonths = arrestMember(ctx, p.id, roll).daspo?.months ?? null;
  } else if (u < clamp((fx.arrest + fx.stop) * st.arrest * worse, 0, 1)) {
    res.stopped = true;
    res.daspoMonths = stopMember(ctx, p.id, roll).daspo?.months ?? null;
  }
  // Relations with the members who were there (the first ones: the closest to him in the fight).
  for (const m of participants.slice(0, 6)) changeRelation(world, p.id, m.id, st.relation);
  if (stance === 'protect' && participants.length > 0) {
    const companion = rng.pick(participants);
    changeRelation(world, p.id, companion.id, st.relation * cfg.protectBonus);
  }
  return res;
}

/** Stores a finished clash and tells the other systems. */
export function finalizeClash(ctx: SimContext, record: ClashRecord): void {
  const list = ctx.world.clashes.history;
  list.push(record);
  const max = ctx.data.balance.clashes.maxHistory;
  if (list.length > max) list.splice(0, list.length - max);
  ctx.bus.emit('clash:resolved', { clashId: record.id, resolution: record.resolution, opponentClubId: record.context.opponentClubId });
}

/** Keep (into the stock) or throw away the illegal loot of a record. */
export function settleLoot(ctx: SimContext, record: ClashRecord, loot: LootEntry[], keep: boolean): void {
  const group = ctx.world.groups[record.context.groupId];
  for (const e of loot) {
    if (keep && group) {
      addItems(ctx.data, group, e.type, e.quantity);
      add(record.loot, e.type, e.quantity);
    } else add(record.lootDiscarded, e.type, e.quantity);
  }
}


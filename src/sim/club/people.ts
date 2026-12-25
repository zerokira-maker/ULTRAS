/** Presidents and liaison officers come and go (balance club.json `president`, `slo`). Lots only. */
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import { round1, lot } from '@/sim/football/math';
import { generatePresident } from '@/sim/football/people';
import { clubState } from '@/sim/football/state';
import { agreementsOf, withdrawAgreement } from './agreements';
import { campaignChance, targetGone } from './campaign';
import { clubNews, tell } from './news';
import { clubAffairs, makeSlo, nameOf, personRng, tellStory } from './state';

function replaceSlo(ctx: SimContext): void {
  const { world, data } = ctx;
  const affairs = clubAffairs(world, data);
  affairs.slo = makeSlo(world, data, world.date);
  const newName = nameOf(affairs.slo);
  tellStory(world, data, { kind: 'newSlo', name: newName });
  tell(ctx, 'slo.new', { newName });
}

/** Another person: on any club nothing else changes. */
function replacePresident(ctx: SimContext, clubId: string): { old: string; next: string } {
  const { world, data } = ctx;
  const club = clubState(world, clubId);
  const old = nameOf(club.president);
  club.president = generatePresident(world, data, personRng(world, lotKey('club', 'newPresident'), world.date, clubId), world.date);
  return { old, next: nameOf(club.president) };
}

/** Ours: who comes starts with softer relations, but does not feel bound by the agreements of the other. */
function ourPresidentLeaves(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.club;
  const club = clubState(world, world.followedClubId);
  const { old, next } = replacePresident(ctx, club.id);
  for (const [groupId, value] of Object.entries(club.relationWithGroups))
    club.relationWithGroups[groupId] = round1(value * cfg.president.keepRelation);
  tellStory(world, data, { kind: 'presidentGone', name: old });
  tellStory(world, data, { kind: 'newPresident', name: next });
  targetGone(ctx, 'president', old);
  tell(ctx, 'president.new', { name: old, newName: next }, true);
  clubNews(ctx, 'president-new', { name: next });
  const agreements = [...new Set(clubAffairs(world, data).agreements.map((a) => a.groupId))].flatMap((id) => agreementsOf(world, id));
  for (const a of agreements)
    if (lot(world.seed, world.date, lotKey('club', 'drop'), a.groupId, a.kind) < cfg.president.dropAgreement) withdrawAgreement(ctx, a);
  if (lot(world.seed, world.date, lotKey('club', 'sloLeaves')) < cfg.slo.withPresident) replaceSlo(ctx);
}

/** Month end: the pressure of the curva, when there is some. */
export function pressPresident(ctx: SimContext): void {
  const { world, data } = ctx;
  if (lot(world.seed, world.date, lotKey('club', 'president')) < campaignChance(world, data, 'president')) ourPresidentLeaves(ctx);
}

/** Season end, every club (football has already made them a year older). */
export function seasonTurnover(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.club;
  const affairs = clubAffairs(world, data);
  affairs.slo.age += 1;
  const { id: sloId } = affairs.slo;
  for (const clubId of Object.keys(world.clubs).sort()) {
    const { age } = clubState(world, clubId).president;
    const chance = Math.min(cfg.president.max, cfg.president.base + cfg.president.perYear * Math.max(0, age - cfg.president.fromAge));
    if (lot(world.seed, world.date, lotKey('club', 'turnover'), clubId) >= chance) continue;
    if (clubId === world.followedClubId) ourPresidentLeaves(ctx);
    else replacePresident(ctx, clubId);
  }
  const stayed = affairs.slo.id === sloId;
  if (stayed && lot(world.seed, world.season, lotKey('club', 'sloLeaves')) < cfg.slo.leaves) replaceSlo(ctx);
}

/** football:coachSacked for our club (its message is in sim/football/system.ts). */
export function ourCoachGone(ctx: SimContext, name: string): void {
  tellStory(ctx.world, ctx.data, { kind: 'coachGone', name });
  targetGone(ctx, 'coach', name);
}

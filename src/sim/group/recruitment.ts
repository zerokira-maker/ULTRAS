/**
 * July membership campaign (sez. 8.2, 14.1 "reclutamento"). Balance group.recruitment.
 *
 *   candidates = round(base + respect * respectFactor + reputation * reputationFactor
 *                + publicImage * imageFactor + U(-noise, noise)
 *                + media.followers.recruits * (reach of its page - 1)), >= 0
 *                the group of the protagonist, or the one he frequents: * (1 + pull of his «Imprese», sim/ventures)
 *   each candidate: ideology drawn around the group line, sign-equivariant:
 *     offset = |N(0, ideology.members.positionStdev)|, "more extreme" with extremeShare,
 *     else towards the centre (radialStep). A group exactly at 0 recruits at 0:
 *     no random side is ever drawn (mirror symmetry).
 *     intensity = N(group intensity, ideology.members.intensityStdev)
 *   joins with p = 1 - ideologyReject * friction(candidate, group);
 *   detailed (generateNpcMember, card-holder) while below detailedCap, else baseMembers += 1.
 *   its honour: a point more or less of loyalty and reliability for who is on file, never more people
 *   (balance honour.weights.newcomer);
 *   baseMembers += round(baseMembersDrift * (respect - 50) / 50), >= 0.
 * Sonnet: per-city ideology composition (sez. 14.1 "quartiere/città") can bias the
 * candidates later by changing the lean passed here.
 */
import type { SimContext } from '@/core/system';
import type { Ideology } from '@/data/schemas/people';
import { ROLE } from '@/data/schemas/content';
import { clubDef } from '@/sim/football/defs';
import { clamp, normal } from '@/sim/football/math';
import { friction, positionAxis, radialStep, symmetricRound } from '@/sim/ideology/math';
import { reachOf } from '@/sim/media/state';
import { generateNpcMember } from '@/sim/members/generate';
import { honourPull } from './honour';
import { addMemberToGroup } from './membership';
import { venturePull } from '@/sim/ventures/relief';
import { detailedCap, protagonistGroupId } from './queries';
import type { Group } from './types';

export interface RecruitmentReport {
  candidates: number;
  joined: number;
  detailed: number;
}

/** Ideology of a newcomer around the group line. Sign-equivariant: mirrored groups get mirrored people. */
export function newcomerIdeology(ctx: SimContext, group: Pick<Group, 'ideology' | 'ideologyPosition'>): Ideology {
  const { data, rng } = ctx;
  const icfg = data.balance.ideology.members;
  const offset = Math.abs(normal(rng, 0, icfg.positionStdev));
  const extreme = rng.chance(data.balance.group.recruitment.extremeShare);
  const position = radialStep(group.ideologyPosition, offset, !extreme);
  const intensity = Math.round(clamp(normal(rng, group.ideology.intensity, icfg.intensityStdev), 0, 100));
  return { axis: positionAxis(position), intensity };
}

export function runRecruitment(ctx: SimContext, group: Group): RecruitmentReport {
  const { world, data, rng } = ctx;
  const cfg = data.balance.group.recruitment;
  const s = group.stats;
  const raw =
    cfg.base +
    s.respect * cfg.respectFactor +
    s.reputation * cfg.reputationFactor +
    s.publicImage * cfg.imageFactor +
    rng.range(-cfg.noise, cfg.noise) +
    (world.media.social[group.id] ? data.balance.media.followers.recruits * (reachOf(world, data, group) - 1) : 0);
  const candidates = Math.max(0, Math.round(raw * (group.id === protagonistGroupId(world) ? venturePull(world) : 1)));
  const report: RecruitmentReport = { candidates, joined: 0, detailed: 0 };
  const city = clubDef(data, group.clubId).city;
  const better = symmetricRound(honourPull(data, group) * data.balance.honour.weights.newcomer);
  for (let i = 0; i < candidates; i++) {
    const ideology = newcomerIdeology(ctx, group);
    if (!rng.chance(1 - cfg.ideologyReject * friction(data, ideology, group))) continue;
    report.joined += 1;
    if (group.memberIds.length >= detailedCap(world, data, group)) {
      group.baseMembers += 1;
      continue;
    }
    const m = generateNpcMember(world, data, rng, {
      groupId: group.id,
      roles: [ROLE.cardHolder],
      city,
      joinedOn: world.date,
      yearsInGroup: 0,
      ideology,
      ageRange: cfg.age,
    });
    m.attributes.loyalty = clamp(m.attributes.loyalty + better, 1, 20);
    m.hidden.reliability = clamp(m.hidden.reliability + better, 1, 20);
    addMemberToGroup(world, m.id, group.id);
    // Generated with the role already in m.roles: keep Group.roles in sync by hand (as generation does).
    (group.roles[ROLE.cardHolder] ??= []).push(m.id);
    report.detailed += 1;
  }
  group.baseMembers = Math.max(
    0,
    group.baseMembers + Math.round((cfg.baseMembersDrift * (s.respect - 50)) / 50),
  );
  ctx.bus.emit('group:recruitment', { groupId: group.id, ...report });
  return report;
}

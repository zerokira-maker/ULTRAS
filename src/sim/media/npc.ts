/**
 * Our group when the protagonist does not do it himself (balance media.json `npc`): who runs the page
 * posts, who speaks for the group answers what happens. Every draw is a lot.
 */
import { addDays, diffDays } from '@/core/date';
import { lotKey } from '@/core/lots';
import type { SimContext } from '@/core/system';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import {
  POST_TOPICS,
  STATEMENT_SUBJECTS,
  type PostTone,
  type StatementStance,
} from '@/data/schemas/mediaBalance';
import { clubGroup } from '@/sim/club/who';
import { lot } from '@/sim/football/math';
import { groupLeaderId } from '@/sim/group/queries';
import type { Group } from '@/sim/group/types';
import { postBlock, publishPost } from './posts';
import { issueStatement, occasionOf, statementBlock } from './statements';
import { AVERAGE, pageRunner, protagonistSpeaks, TOP, voiceOf } from './who';

const temperament = (world: World, id: string | null): number =>
  world.members[id ?? '']?.attributes.temperament ?? AVERAGE;

/** Week end: the page has been silent for a while. */
export function npcPost(ctx: SimContext): void {
  const { world, data } = ctx;
  const cfg = data.balance.media.npc;
  const group = clubGroup(world);
  const authorId = group && pageRunner(group);
  if (!group || !authorId || authorId === world.protagonistId) return;
  const last = world.media.posts.findLast((p) => p.groupId === group.id);
  if (last && diffDays(last.date, world.date) < cfg.gapDays) return;
  const topics = POST_TOPICS.filter((topic) => !postBlock(world, data, group, topic));
  const draw = (what: string): number => lot(world.seed, world.date, lotKey('media', 'npcPost'), what);
  const topic = topics[Math.floor(draw('topic') * topics.length)];
  if (!topic) return;
  const sharp = (cfg.sharp * temperament(world, authorId)) / TOP;
  const mood = draw('tone');
  const tone: PostTone = mood < sharp ? 'sharp' : mood < sharp + cfg.proud ? 'proud' : 'sober';
  publishPost(ctx, group, authorId, topic, tone);
}

function stanceOf(world: World, data: GameData, group: Group, refId: string): StatementStance {
  const { hardAt, openAt } = data.balance.media.npc;
  const mood =
    lot(world.seed, refId, lotKey('media', 'npcStance')) +
    (temperament(world, groupLeaderId(group)) - AVERAGE) / TOP;
  return mood >= hardAt ? 'hard' : mood < openAt ? 'open' : 'firm';
}

/** Day start: some days after what happened, or never. A pause only makes it later. */
export function npcStatement(ctx: SimContext): void {
  const { world, data } = ctx;
  const { delay, chance } = data.balance.media.npc;
  const group = clubGroup(world);
  if (!group || protagonistSpeaks(world, data, group)) return;
  const authorId = voiceOf(world, data, group);
  if (!authorId) return;
  for (const subject of STATEMENT_SUBJECTS) {
    const occasion = occasionOf(world, data, group, subject);
    if (!occasion) continue;
    const refId = occasion.refId ?? occasion.since;
    const draw = (key: 'npcStatement' | 'npcDelay'): number =>
      lot(world.seed, refId, lotKey('media', key), subject);
    const wait = delay.min + Math.floor(draw('npcDelay') * (delay.max - delay.min + 1));
    if (draw('npcStatement') >= chance[subject] || world.date < addDays(occasion.since, wait)) continue;
    if (statementBlock(world, data, group, subject)) continue;
    issueStatement(ctx, group, authorId, subject, stanceOf(world, data, group, refId));
    return;
  }
}

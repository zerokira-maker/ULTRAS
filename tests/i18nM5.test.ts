import { HONOUR_KINDS, HONOUR_WORDS } from '@/data/schemas/honourBalance';
import { describe, expect, it } from 'vitest';
import en from '@/i18n/en.json';
import it_ from '@/i18n/it.json';
import { rawGameData } from '@/data';
import { loadGameData } from '@/data/loader';
import {
  CLASH_GROUP_CHOICES,
  CLASH_OUTCOMES,
  CLASH_PLACES,
  CLASH_RESOLUTIONS,
  CLASH_STANCES,
} from '@/data/schemas/clashesBalance';
import { CAMPAIGN_TARGETS, REQUEST_KINDS } from '@/data/schemas/clubBalance';
import { ITEM_STORAGES } from '@/data/schemas/itemsBalance';
import { ROLE } from '@/data/schemas/content';
import { EQUIPMENT } from '@/data/schemas/equipmentBalance';
import { VOICE_LEVELS } from '@/data/schemas/accountsBalance';
import { MERCH } from '@/data/schemas/merchBalance';
import { COMMON_KINDS } from '@/data/schemas/curvaBalance';
import { RIVALRY_EVENT_KINDS } from '@/data/schemas/rivalsBalance';
import { CLUB_EPISODES } from '@/sim/club/types';
import { CLUB_ERRORS } from '@/sim/club/who';
import { CURVA_ERRORS } from '@/sim/curva/common';
import { CURVA_EPISODES, FALL_CAUSES, PHASE_KINDS, RISE_CAUSES } from '@/sim/curva/types';
import { CASH_KINDS } from '@/sim/economy/ledger';
import { FUNDRAISING_ERRORS, fundraisingErrorKey } from '@/sim/economy/fundraising';
import { ACCOUNTS_ERRORS, accountsErrorKey } from '@/sim/economy/accounts';
import { ACCOUNTS_MESSAGES, ACCOUNTS_NEWS } from '@/sim/economy/accountsMessages';
import { GIVE_TO } from '@/data/schemas/purseBalance';
import { GIVE_ERRORS, giveErrorKey } from '@/sim/economy/giving';
import { ODD_JOB_ERRORS, oddJobErrorKey } from '@/sim/economy/oddJobs';
import { PURSE_KINDS } from '@/sim/economy/purse';
import { JOB_COSTS } from '@/sim/economy/purseViews';
import { realData } from './helpers';
import { MERCH_ERRORS, merchErrorKey } from '@/sim/economy/merch';
import { MERCH_MESSAGES, MERCH_NEWS } from '@/sim/economy/merchMessages';
import { EQUIPMENT_ERRORS, unitsOf } from '@/sim/group/equipment';
import { EQUIPMENT_MESSAGES, equipmentNamesKey } from '@/sim/group/equipmentMessages';
import { LEGAL_CASE_KINDS } from '@/sim/members/types';
import { BANNED_GESTURES, BANNED_TREATMENTS } from '@/data/schemas/bannedBalance';
import { SOLIDARITY_KINDS, SOLIDARITY_MEANS } from '@/data/schemas/solidarityBalance';
import { DEALING_KINDS, TIE_WORDS } from '@/data/schemas/dealingsBalance';
import { DEALINGS_ERRORS, dealingsErrorKey } from '@/sim/economy/dealingsCommands';
import { DEALINGS_MESSAGES, DEALINGS_NEWS } from '@/sim/economy/dealingsMoves';
import { BANNED_ERRORS, bannedErrorKey } from '@/sim/law/banned';
import { BANNED_MESSAGES } from '@/sim/law/bannedMoves';
import { MOVEMENT_CAUSES, MOVEMENT_OUTCOMES } from '@/data/schemas/movementBalance';
import { MOVEMENT_ERRORS, movementErrorKey } from '@/sim/movement/rules';
import { TIE_ERRORS } from '@/sim/rivals/ties';
import { RIVALRY_TYPES, TIE_FACTORS } from '@/sim/rivals/types';

type Tree = { [k: string]: string | Tree };

function has(tree: Tree, key: string): boolean {
  let cur: string | Tree | undefined = tree;
  for (const part of key.split('.')) {
    if (typeof cur !== 'object' || cur === null) return false;
    cur = cur[part];
  }
  return cur !== undefined && (typeof cur === 'string' ? cur.trim() !== '' : Object.keys(cur).length > 0);
}

/** Dynamic keys of M5 (clashes, law, rivals, items): built from templates in the simulation code. */
function m5Keys(): string[] {
  const data = loadGameData(rawGameData);
  const keys: string[] = [];
  const titleBody = (base: string) => keys.push(`${base}.title`, `${base}.body`);
  for (const stage of ['group', 'opportunity', 'stance', 'loot']) titleBody(`inbox.clash.decision.${stage}`);
  for (const r of CLASH_RESOLUTIONS) titleBody(`inbox.clash.result.${r}`);
  for (const r of CLASH_RESOLUTIONS) titleBody(`news.clash.${r}`);
  for (const k of ['pezzaLost', 'pezzaTaken']) {
    titleBody(`inbox.clash.${k}`);
    titleBody(`news.clash.${k}`);
  }
  for (const p of CLASH_PLACES) keys.push(`clash.place.${p}`);
  for (const c of CLASH_GROUP_CHOICES) keys.push(`clash.choice.${c}`);
  for (const s of CLASH_STANCES) keys.push(`clash.stance.${s}`);
  for (const l of ['keep', 'discard']) keys.push(`clash.loot.${l}`);
  for (const r of CLASH_RESOLUTIONS) keys.push(`clash.resolution.${r}`);
  for (const k of ['stop', 'arrest', 'daspo', 'daspoExpired', 'convocation', 'search.found', 'search.clean'])
    titleBody(`inbox.law.${k}`);
  keys.push('error.clash.noGroup', 'error.clash.unknownOpponent', 'error.matchday.panel.noPyro');
  keys.push('error.matchday.carried.unknownItem', 'error.matchday.carried.tooMany');
  for (const t of Object.keys(data.balance.items.types)) keys.push(`item.type.${t}`);
  for (const s of ITEM_STORAGES) keys.push(`item.storage.${s}`);
  for (const t of RIVALRY_TYPES) keys.push(`rivalry.type.${t}`);
  for (const k of RIVALRY_EVENT_KINDS) keys.push(`rivalry.event.${k}`);
  // Changes of type between two fanbases (sim/rivals/news.ts).
  for (const k of ['better-rival', 'better-neutral', 'better-friendly', 'better-twinned'])
    titleBody(`news.rivals.${k}`);
  for (const k of ['worse-friendly', 'worse-neutral', 'worse-rival', 'worse-hatred']) titleBody(`news.rivals.${k}`);
  // Motions on our twinnings (sim/rivals/diplomacy.ts, commands.ts).
  for (const k of TIE_ERRORS) keys.push(`error.rivals.${k}`);
  for (const k of ['boardYes.twin', 'boardNo.twin', 'boardYes.break', 'boardNo.break', 'accepted', 'refused'])
    titleBody(`rivalsMsg.${k}`);
  for (const k of ['twinned', 'friendly']) titleBody(`rivalsMsg.broken.${k}`);
  for (const k of TIE_FACTORS) keys.push(`rivalsMsg.refused.reason.${k}`, `fanbasesUi.tie.factor.${k}.bad`);
  // The other terms are never in favour (sim/rivals/ties.ts answerTerms).
  for (const k of ['bond', 'reputation', 'negotiation', 'honour']) keys.push(`fanbasesUi.tie.factor.${k}.good`);
  // A friend who calls for help (sim/rivals/allyCall.ts), and the honour of the groups.
  for (const k of ['yes', 'no', 'silent', 'helped', 'betrayed']) titleBody(`rivalsMsg.call.${k}`);
  for (const k of HONOUR_KINDS) keys.push(`honourUi.kind.${k}`);
  // National campaign and truces (sim/movement, sim/rivals/truces.ts).
  for (const k of MOVEMENT_ERRORS) keys.push(movementErrorKey(k));
  for (const k of MOVEMENT_CAUSES) keys.push(`movementUi.cause.${k}`, `movementUi.start.hint.${k}`);
  for (const k of [...MOVEMENT_OUTCOMES, 'withdrawn']) keys.push(`movementUi.outcome.${k}`);
  for (const k of ['low', 'medium', 'high']) keys.push(`movementUi.word.${k}`, `movementUi.board.${k}`);
  for (const k of ['alone', 'board']) keys.push(`movementUi.start.confirm.${k}`);
  for (const k of ['voteYes', 'voteNo', 'withdrawn', 'end.compromise', 'end.failed']) titleBody(`movementMsg.${k}`);
  for (const k of ['won', 'partial']) for (const b of ['title', 'measure', 'next', 'prices', 'tv']) keys.push(`movementMsg.end.${k}.${b}`);
  for (const k of ['start', 'wave', ...MOVEMENT_OUTCOMES]) titleBody(`news.movement.${k}`);
  for (const k of ['yes', 'no', 'ours', 'over', 'brokenUs', 'brokenThem']) titleBody(`truceMsg.${k}`);
  for (const k of ['made', 'broken']) titleBody(`news.truce.${k}`);
  keys.push('error.clash.truce');
  for (const k of HONOUR_WORDS) keys.push(`honourUi.word.${k}`);
  // Members with a DASPO (sim/law/banned.ts, bannedMoves.ts, bannedViews.ts).
  for (const k of BANNED_ERRORS) keys.push(bannedErrorKey(k));
  for (const k of BANNED_MESSAGES) titleBody(`bannedMsg.${k}`);
  for (const k of BANNED_TREATMENTS) keys.push(`bannedUi.treatment.${k}`);
  for (const k of BANNED_GESTURES) keys.push(`bannedUi.gesture.${k}`, `bannedUi.do.${k}`, `bannedUi.propose.${k}`);
  for (const k of ['banner', 'collection']) keys.push(`bannedUi.all.${k}.name`, `bannedUi.all.${k}.hint`);
  for (const k of ['direct', 'ask', 'own']) keys.push(`bannedUi.about.${k}`);
  // People outside the curva the group has helped (sim/group/solidarity.ts).
  for (const k of SOLIDARITY_KINDS) keys.push(`solidarityUi.kind.${k}`);
  for (const k of SOLIDARITY_MEANS) keys.push(`solidarityUi.means.${k}`);
  for (const k of ['quiet', 'shown']) keys.push(`solidarityUi.how.${k}`);
  for (const k of [...SOLIDARITY_KINDS, 'shown']) titleBody(`news.solidarity.${k}`);
  // Money from outside the curva (sim/economy/dealings*.ts).
  for (const k of DEALINGS_ERRORS) keys.push(dealingsErrorKey(k));
  for (const k of DEALINGS_MESSAGES) titleBody(`dealingsMsg.${k}`);
  for (const k of DEALINGS_NEWS) titleBody(`news.dealings.${k}`);
  for (const k of DEALING_KINDS) keys.push(`dealingsUi.kind.${k}`);
  for (const k of TIE_WORDS) keys.push(`dealingsUi.tie.${k}`);
  for (const k of ['confirm', 'confirmShort']) keys.push(`dealingsUi.leave.${k}`);
  // Cash movements of the group (GroupScreen).
  for (const k of CASH_KINDS) keys.push(`groupUi.finance.${k}`);
  // Life of the curva and its common decisions (sim/curva).
  for (const k of PHASE_KINDS) keys.push(`curva.phase.${k}`);
  for (const k of [...RISE_CAUSES, ...FALL_CAUSES]) keys.push(`curva.cause.${k}`);
  for (const k of RISE_CAUSES) titleBody(`curvaMsg.rise.${k}`);
  for (const k of FALL_CAUSES) titleBody(`curvaMsg.fall.${k}`);
  for (const k of CURVA_EPISODES) keys.push(`curva.episode.${k}`);
  for (const k of CURVA_ERRORS) keys.push(`error.curva.${k}`);
  for (const k of COMMON_KINDS) {
    keys.push(`curva.common.${k}.name`, `curva.common.${k}.hint`);
    for (const m of ['yes', 'no', 'alone']) titleBody(`curvaMsg.${m}.${k}`);
  }
  for (const k of ['support', 'trip']) for (const m of ['npcYes', 'npcNo']) titleBody(`curvaMsg.${m}.${k}`);
  for (const k of ['merged', 'mergedUs', 'mediation.yes', 'mediation.no', 'lostSeat']) titleBody(`curvaMsg.${k}`);
  for (const r of [ROLE.curvaSpokesperson, ROLE.capoUltras]) for (const m of ['confirmed', 'lost']) titleBody(`curvaMsg.${m}.${r}`);
  // Spending of the groups he does not lead (sim/curva/spending.ts, sim/support/leaderPlan.ts).
  for (const k of ['news.curvaChoreography', 'inbox.matchday.leaderChoreography', 'inbox.matchday.sharedCost']) titleBody(k);
  keys.push('inbox.matchday.leaderChoreography.bodyOpen');
  // Dealings with the club (sim/club).
  for (const e of CLUB_ERRORS) keys.push(`error.club.${e}`);
  keys.push('matchday.locked.sectorClosed', 'matchday.panel.closed');
  for (const k of REQUEST_KINDS) {
    keys.push(`society.request.${k}.name`, `society.request.${k}.hint`);
    for (const m of ['asked', 'yes', 'no']) titleBody(`clubMsg.${m}.${k}`);
  }
  for (const k of CAMPAIGN_TARGETS) {
    keys.push(`society.target.${k}`);
    for (const m of ['start', 'won']) titleBody(`clubMsg.campaign.${m}.${k}`);
    for (const m of [`campaign-${k}`, `${k}-gone`]) titleBody(`news.clubLife.${m}`);
  }
  for (const k of ['president-new', 'closed-sector', 'outside', 'agreement']) titleBody(`news.clubLife.${k}`);
  for (const k of CLUB_EPISODES) keys.push(`society.episode.${k}`);
  for (const k of ['voteYes', 'voteNo', 'end', 'idle', 'stale']) titleBody(`clubMsg.campaign.${k}`);
  for (const k of ['withdrawn', 'talk.yes', 'talk.no', 'picket.done', 'president.new', 'slo.new']) titleBody(`clubMsg.${k}`);
  for (const k of ['announced', 'noMatch', 'repeat', 'leaderOutside', 'leaderHome', 'after.outside', 'after.home', 'incident', 'missed'])
    titleBody(`clubMsg.closure.${k}`);
  for (const k of LEGAL_CASE_KINDS) keys.push(`law.case.${k}`);
  // Flags, drums and megaphones (sim/group/equipment*.ts).
  for (const k of EQUIPMENT_ERRORS) keys.push(`error.equipment.${k}`);
  for (const k of EQUIPMENT_MESSAGES) titleBody(`equipMsg.${k}`);
  for (const k of EQUIPMENT) keys.push(`equipUi.what.${k}`);
  for (let n = 1; n < 2 ** EQUIPMENT.length; n++) keys.push(equipmentNamesKey(unitsOf((type) => (n >> EQUIPMENT.indexOf(type)) & 1)));
  // The accounts and who keeps them (sim/economy/accounts*.ts).
  for (const k of ACCOUNTS_ERRORS) keys.push(accountsErrorKey(k));
  for (const [k, bodies] of Object.entries(ACCOUNTS_MESSAGES)) keys.push(`accMsg.${k}.title`, ...bodies.map((b) => `accMsg.${k}.${b}`));
  for (const k of ACCOUNTS_NEWS) titleBody(`news.accounts.${k}`);
  for (const k of VOICE_LEVELS) keys.push(`accountsUi.voices.${k}`);
  for (const k of ['Repaid', 'MergerRepaid', 'Dealings', 'MergerDealings', 'RepaidDealings', 'MergerRepaidDealings']) keys.push(`inbox.monthlyReport.detail${k}`);
  // The protagonist's own money (sim/economy/purse*.ts, giving.ts, oddJobs.ts).
  for (const k of GIVE_ERRORS) keys.push(giveErrorKey(k));
  for (const k of ODD_JOB_ERRORS) keys.push(oddJobErrorKey(k));
  for (const k of PURSE_KINDS) keys.push(`purseUi.kind.${k}`);
  for (const k of GIVE_TO) keys.push(`purseUi.to.${k}`, `purseUi.toHint.${k}`, `purseUi.give.${k}`);
  for (const k of JOB_COSTS) keys.push(`purseUi.cost.${k}`);
  for (const { id } of realData().balance.purse.oddJobs.jobs) keys.push(`purseUi.job.${id}.name`, `purseUi.job.${id}.text`);
  for (const k of ['card', 'money']) keys.push(`profile.tab.${k}`);
  // Merchandise, collections and parties (sim/economy/merch*.ts, fundraising*.ts).
  for (const k of MERCH_ERRORS) keys.push(merchErrorKey(k));
  for (const k of FUNDRAISING_ERRORS) keys.push(fundraisingErrorKey(k));
  for (const k of MERCH_MESSAGES) titleBody(`merchMsg.${k}`);
  for (const k of ['leftover.bodyPoor', 'leftover.bodyThrown', 'collection.bodyPoor', 'party.bodyPoor', 'party.bodyGood']) keys.push(`merchMsg.${k}`);
  for (const k of MERCH_NEWS) titleBody(`news.merch.${k}`);
  for (const k of MERCH) keys.push(`merch.name.${k}`, `merch.the.${k}`, `merch.many.${k}`);
  for (const k of ['collection', 'party']) keys.push(`merchUi.${k}`, `merchUi.${k}Line`, `merchUi.${k}Do`, `merchUi.notMine.${k}`);
  for (const k of ['leader', 'seller', 'none']) keys.push(`merchUi.access.${k}`);
  keys.push('error.matchday.panel.noFlags');
  return keys;
}

describe('M5 dynamic i18n keys', () => {
  const keys = m5Keys();

  it('covers every clash resolution and outcome', () => {
    expect(CLASH_OUTCOMES.every((o) => CLASH_RESOLUTIONS.includes(o))).toBe(true);
    expect(keys.length).toBeGreaterThan(100);
  });

  it('exist in it.json', () => {
    expect(keys.filter((k) => !has(it_ as Tree, k))).toEqual([]);
  });

  it('exist in en.json', () => {
    expect(keys.filter((k) => !has(en as Tree, k))).toEqual([]);
  });
});

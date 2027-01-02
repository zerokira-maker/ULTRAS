/** View model of the members with a DASPO and of what can be done for them (questura screen, M11). Read-only. */
import type { GameDate } from '@/core/date';
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import { BANNED_TREATMENTS, type BannedGesture, type BannedTreatment } from '@/data/schemas/bannedBalance';
import { fullName } from '@/sim/members/people';
import type { Member } from '@/sim/members/types';
import {
  bannedErrorKey,
  bannedOf,
  bannedRole,
  gestureBlock,
  gestureCost,
  lastGesture,
  otherBanned,
  treatmentOf,
  visitIsOwn,
  type BannedMode,
  type GestureDone,
} from './banned';

export interface GestureView {
  kind: BannedGesture;
  /** Euro: of the group, or his own for a visit he makes by himself. */
  cost: number;
  ownMoney: boolean;
  /** Why not today (error.banned.*), null when he can. */
  blockKey: string | null;
}

export interface BannedPersonView {
  id: string;
  name: string;
  until: GameDate;
  reporting: boolean;
  treatment: BannedTreatment;
  last: GestureDone | null;
  /** Only what is up to the protagonist, even if not today. */
  gestures: GestureView[];
}

export interface BannedView {
  mode: BannedMode;
  /** Who has been left alone comes first. The protagonist is not among them. */
  people: BannedPersonView[];
  /** Banner and collection for all of them; empty when it is not up to him, or there is nobody. */
  forAll: (GestureView & { last: GameDate | null })[];
  /** A banner has been decided and waits for the next home match. */
  bannerWaiting: boolean;
  /** Days of the two limits, for the texts. */
  supportedDays: number;
  forgottenDays: number;
}

export function getBannedView(world: World, data: GameData): BannedView | null {
  const role = bannedRole(world, data);
  if (typeof role === 'string') return null;
  const { group, mode } = role;
  const view = (kind: BannedGesture, id: string | null): GestureView => {
    const block = gestureBlock(world, data, role, kind, id);
    const ownMoney = kind === 'visit' && visitIsOwn(mode);
    return {
      kind,
      cost: ownMoney ? data.balance.banned.own.cost : gestureCost(data, kind, id === null ? bannedOf(world, group).length : null),
      ownMoney,
      blockKey: block && bannedErrorKey(block),
    };
  };
  const people = otherBanned(world, group)
    .map((m): BannedPersonView => ({
      id: m.id,
      name: fullName(m),
      until: m.status.daspo!.until,
      reporting: m.status.daspo!.reporting,
      treatment: treatmentOf(world, data, group, m) ?? 'waiting',
      last: lastGesture(group, m),
      gestures: (mode === 'own' ? (['visit'] as const) : (['collection', 'visit', 'job'] as const)).map((k) => view(k, m.id)),
    }))
    .sort(
      (a, b) =>
        BANNED_TREATMENTS.indexOf(b.treatment) - BANNED_TREATMENTS.indexOf(a.treatment) ||
        a.name.localeCompare(b.name, 'it') ||
        (a.id < b.id ? -1 : 1),
    );
  return {
    mode,
    people,
    forAll:
      mode === 'own' || people.length === 0
        ? []
        : (['banner', 'collection'] as const).map((k) => ({ ...view(k, null), last: group.banned?.all[k] ?? null })),
    bannerWaiting: !!group.banned?.banner,
    supportedDays: data.balance.banned.supportedDays,
    forgottenDays: data.balance.banned.forgottenDays,
  };
}

/** How his group treats the protagonist while he has a DASPO; null without one, or without a group. */
export function ownTreatment(world: World, data: GameData, p: Member): { treatment: BannedTreatment; last: GestureDone | null } | null {
  const role = bannedRole(world, data);
  if (typeof role === 'string' || p.groupId !== role.group.id) return null;
  const treatment = treatmentOf(world, data, role.group, p);
  return treatment && { treatment, last: lastGesture(role.group, p) };
}

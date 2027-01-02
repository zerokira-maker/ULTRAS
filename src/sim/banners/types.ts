/** Stolen pezze (world.banners). Absent until the first theft; older saves are read by store.ts. */
import type { GameDate } from '@/core/date';
import type { AggregateGroup } from '@/sim/curva/types';

type ID = string;

export interface BannerTheft {
  id: ID;
  on: GameDate;
  byClubId: ID;
  /** null: nobody in particular of that curva. */
  byGroupId: ID | null;
  byName: string;
  fromClubId: ID;
  fromGroupId: ID;
  fromName: string;
  /** null: whoever took it keeps it. */
  burnedOn: GameDate | null;
}

/** A group that will be born where one has ended (curvas of the other clubs). */
export interface Rebirth {
  clubId: ID;
  dueOn: GameDate;
  size: number;
  /** The line and the standing of the group that ended: its people start again. */
  ideology: AggregateGroup['ideology'];
  ideologyPosition: number;
  stats: AggregateGroup['stats'];
  /** Honour it had. Missing = neutral. */
  honour?: number;
}

/** The protagonist's group has ended: he can join another one or found his own. */
export interface Downfall {
  groupId: ID;
  groupName: string;
  on: GameDate;
  /** Who could follow him, the closest first. */
  followers: ID[];
}

export interface BannersState {
  /** Oldest first. */
  thefts: BannerTheft[];
  rebirths: Rebirth[];
  /** Groups of our curva that lost their pezza today: they end with the day. */
  ending: ID[];
  downfall: Downfall | null;
}

/**
 * THE single place that defines which systems run and in which order.
 * Every hook (onDayStart, onMatchday, onDayEnd, onWeekEnd, onMonthEnd,
 * onSeasonEnd) iterates this list top to bottom.
 *
 * Changing the order changes the simulation (and the RNG sequence): existing
 * saves stay loadable but diverge from a run made with the old order.
 *
 * Planned order as systems arrive (sez. 7):
 *   weather -> politics -> football -> club -> members -> group -> curva -> rivals
 *   -> ideology -> trips -> clashes -> law -> economy -> media -> career -> events
 * career runs before events so that events see the day's attendance, tasks and results.
 * M4b: support (settles the matchday on football:matchPlayed) runs right after football.
 * M3: football -> members -> group -> curva -> ideology -> economy -> career -> events.
 * M5: football -> support -> members -> group -> curva -> rivals -> ideology -> trips
 *     -> clashes -> law -> economy -> career -> events.
 *     trips (Sonnet) opens clashes on travel days; clashes expires unanswered decisions;
 *     law lifts expired DASPO before career reads the day's attendance.
 * M7: club right after support: it reads results and sanctions of the day, and closes the sector
 *     before the other systems of the morning look at the next match.
 *     media between economy and career: clashes, sanctions and prescriptions of the day are known,
 *     career and events read the page of the group as it is now.
 * M8: group.hq right after the finances of the month: it acts on the rent that was not paid; group.equipment
 *     after it: what is bought must fit in the place of today; economy.merch then, with the cash and the room left, and
 *     economy.accounts last: a treasurer who steals takes from what remains.
 *     politics first of all: trips, gates and events of the morning already know the measures of the government.
 * M10: goals between career and events: attendance, tasks and roles of the day are known, and what is reached on
 *     30 June counts at the assembly of that evening (group, onSeasonEnd).
 * M11: movement right after rivals: measures, club and ties of the day are known, and it steps the truces too: trips and
 *     clashes of the day already see them. economy.dealings between law and the monthly report: what comes in is in the
 *     report and pays the rent of the same month.
 * M12: ventures after banners, the very last: it only reads the day, and its messages have ids of their own.
 * pet last but for those two: the animal of the group, nothing depends on it.
 */
import type { SimSystem } from './system';
import { accountsSystem } from '@/sim/economy/accountsSystem';
import { merchSystem } from '@/sim/economy/merchSystem';
import { dealingsSystem } from '@/sim/economy/dealingsSystem';
import { monthlyReportSystem } from '@/sim/economy/monthlyReport';
import { footballSystem } from '@/sim/football/system';
import { supportSystem } from '@/sim/support/system';
import { clubSystem } from '@/sim/club/system';
import { careerSystem } from '@/sim/career/system';
import { goalsSystem } from '@/sim/goals/system';
import { eventsSystem } from '@/sim/events/system';
import { membersSystem } from '@/sim/members/system';
import { groupSystem } from '@/sim/group/system';
import { equipmentSystem } from '@/sim/group/equipmentSystem';
import { bannersSystem } from '@/sim/banners/system';
import { petSystem } from '@/sim/group/pet';
import { hqSystem } from '@/sim/group/hqSystem';
import { curvaSystem } from '@/sim/curva/system';
import { ideologySystem } from '@/sim/ideology/system';
import { rivalsSystem } from '@/sim/rivals/system';
import { movementSystem } from '@/sim/movement/system';
import { venturesSystem } from '@/sim/ventures/system';
import { tripsSystem } from '@/sim/trips/system';
import { clashesSystem } from '@/sim/clashes/system';
import { lawSystem } from '@/sim/law/system';
import { mediaSystem } from '@/sim/media/system';
import { politicsSystem } from '@/sim/politics/system';

export const SYSTEM_ORDER: readonly SimSystem[] = [
  politicsSystem,
  footballSystem,
  supportSystem,
  clubSystem,
  membersSystem,
  groupSystem,
  curvaSystem,
  rivalsSystem,
  movementSystem,
  ideologySystem,
  tripsSystem,
  clashesSystem,
  lawSystem,
  dealingsSystem,
  monthlyReportSystem,
  hqSystem,
  equipmentSystem,
  merchSystem,
  accountsSystem,
  mediaSystem,
  careerSystem,
  goalsSystem,
  eventsSystem,
  petSystem,
  bannersSystem,
  venturesSystem,
];

/** Pure logic of "To do now" on the Home screen: what waits for the protagonist, the most pressing first. */
import { diffDays, type GameDate } from '@/core/date';
import type { TextParams } from '@/core/world';
import type { CareerOptionsView, MatchPlanView, TaskView } from '@/sim/career/views';

export const TODO_LIMIT = 3;
/** Days before a match when he is asked whether he goes. */
const MATCH_DAYS = 7;

/** Texts: homeTodo.<kind>.{title,note,button}; decisions and tasks have a title of their own. */
export type TodoKind = 'decision' | 'task' | 'match' | 'ticket' | 'stand' | 'hub' | 'leave';

export interface Todo {
  kind: TodoKind;
  /** Message, task or match it is about. */
  id: string;
  titleKey: string;
  params: TextParams;
  /** Price of it, when there is one. */
  cost: number | null;
  /** Last day, when there is one. */
  dueOn: GameDate | null;
}

export interface TodoSource {
  today: GameDate;
  money: number;
  decisions: readonly { id: string; titleKey: string; params?: TextParams }[];
  tasks: readonly Pick<TaskView, 'id' | 'titleKey' | 'params' | 'approachId' | 'dueOn'>[];
  options: Pick<CareerOptionsView, 'seasonTicket' | 'hub' | 'joining' | 'stands' | 'standPosition'> | null;
  /** The next match of the club. */
  next: Pick<MatchPlanView, 'matchId' | 'date' | 'opponentName' | 'cost' | 'explicit' | 'attend' | 'commitment'> | null;
}

export function todoList({ today, money, decisions, tasks, options, next }: TodoSource): Todo[] {
  const out: Todo[] = decisions.map((d) => ({
    kind: 'decision',
    id: d.id,
    titleKey: d.titleKey,
    params: d.params ?? {},
    cost: null,
    dueOn: null,
  }));
  for (const task of [...tasks].sort((a, b) => a.dueOn.localeCompare(b.dueOn)))
    if (task.approachId === null)
      out.push({ kind: 'task', id: task.id, titleKey: task.titleKey, params: task.params, cost: null, dueOn: task.dueOn });
  const own = (kind: TodoKind, id: string, cost: number | null, params: TextParams = {}) =>
    out.push({ kind, id, titleKey: `homeTodo.${kind}.title`, params, cost, dueOn: null });
  if (next && !next.explicit && !next.attend && next.cost <= money && diffDays(today, next.date) <= MATCH_DAYS)
    own('match', next.matchId, next.cost, { opponent: next.opponentName });
  if (next?.attend && next.commitment.kind === 'ask' && diffDays(today, next.date) <= MATCH_DAYS)
    own('leave', next.matchId, null, { opponent: next.opponentName });
  if (!options) return out;
  const { seasonTicket, hub, joining, stands, standPosition } = options;
  if (seasonTicket.open && !seasonTicket.owned && seasonTicket.price <= money) own('ticket', 'ticket', seasonTicket.price);
  if (joining && !joining.known) {
    // Where he stands nobody gets to know him.
    if (stands.find((s) => s.position === standPosition)?.relation === 0) own('stand', 'stand', null);
    if (hub.available && !hub.visitedToday && hub.cost <= money && joining.visits < joining.visitsNeeded)
      own('hub', 'hub', hub.cost, { group: joining.groupName });
  }
  return out;
}

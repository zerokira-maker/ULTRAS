import type { GameDate } from './date';
import { newId, type AgendaEntry, type World } from './world';

export type NewAgendaEntry = Omit<AgendaEntry, 'id'>;

/** Adds an entry keeping the agenda sorted by date (stable for equal dates). */
export function addAgendaEntry(world: World, entry: NewAgendaEntry): AgendaEntry {
  const full: AgendaEntry = { ...entry, id: newId(world, 'agenda') };
  const i = world.agenda.findIndex((e) => e.date > full.date);
  if (i < 0) world.agenda.push(full);
  else world.agenda.splice(i, 0, full);
  return full;
}

export function agendaOn(world: World, date: GameDate): AgendaEntry[] {
  return world.agenda.filter((e) => e.date === date);
}

export function isMatchday(world: World, date: GameDate = world.date): boolean {
  return world.agenda.some((e) => e.date === date && e.kind === 'match');
}

/** Removes entries dated before `date`. */
export function prunePastAgenda(world: World, date: GameDate): void {
  if (world.agenda.length > 0 && (world.agenda[0] as AgendaEntry).date < date) {
    world.agenda = world.agenda.filter((e) => e.date >= date);
  }
}

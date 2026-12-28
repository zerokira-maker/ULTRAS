/**
 * What the numbers on the screen were before (sez. 26.2). Only in memory: never saved, and forgotten when
 * another game is opened. A difference is against the last value seen, and stays until time goes on.
 */
import { gameStore, useGameStore } from './store/gameStore';

/** Which way is better for the protagonist: green means "better for me", not "higher". */
export type Better = 'higher' | 'lower' | 'neither';
export type ChangeTone = 'better' | 'worse' | 'neutral';

export interface Change {
  from: number;
  delta: number;
  /** One for every change: the same one shown in two places, or shown again, has the same. */
  serial: number;
}

interface Entry {
  value: number;
  from: number;
  moment: string;
  serial: number;
}

export function toneOf(delta: number, better: Better): ChangeTone {
  if (better === 'neither' || delta === 0) return 'neutral';
  return delta > 0 === (better === 'higher') ? 'better' : 'worse';
}

export class ChangeMemory {
  private game: number | null = null;
  private readonly entries = new Map<string, Entry>();
  private last = 0;
  /** Changes up to this one have already been lit and counted. */
  private played = 0;

  /**
   * The change to show next to a number, if any. Safe to call while rendering, any number of times:
   * the same value at the same moment gives the same answer.
   * @param moment while it stays the same the difference stays too (the date of the game)
   */
  observe(game: number, id: string, value: number, moment: string): Change | null {
    if (game !== this.game) {
      this.game = game;
      this.entries.clear();
    }
    let e = this.entries.get(id);
    if (!e) e = { value, from: value, moment, serial: 0 };
    else if (value !== e.value) e = { value, from: e.value, moment, serial: ++this.last };
    else if (moment !== e.moment) e = { ...e, from: value, moment };
    this.entries.set(id, e);
    return e.value === e.from ? null : { from: e.from, delta: e.value - e.from, serial: e.serial };
  }

  isNew(serial: number): boolean {
    return serial > this.played;
  }

  /** It has been shown: coming back to the screen does not light it again. */
  markPlayed(serial: number): void {
    this.played = Math.max(this.played, serial);
  }
}

export const changeMemory = new ChangeMemory();

/** Looks up the changes of the values on a screen. `moment` defaults to the date of the game. */
export function useChanges(): (id: string, value: number, moment?: string) => Change | null {
  const game = useGameStore((s) => s.game);
  const date = useGameStore((s) => s.snapshot?.date ?? '');
  return (id, value, moment = date) => changeMemory.observe(game, id, value, moment);
}

/**
 * The same for the cells of a table, without following the store: a table can have hundreds, and its rows are
 * asked again whenever the game moves on.
 */
export function changeOf(id: string, value: number, moment?: string): Change | null {
  const { game, snapshot } = gameStore.getState();
  return changeMemory.observe(game, id, value, moment ?? snapshot?.date ?? '');
}

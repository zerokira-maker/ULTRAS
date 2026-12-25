/** world.curva: created on first use (older saves and new games have none), story of the curva. */
import type { World } from '@/core/world';
import type { GameData } from '@/data/loader';
import type { CurvaEpisode, CurvaState } from './types';

export function curvaState(world: World): CurvaState {
  return (world.curva ??= {
    phases: {},
    points: {},
    story: [],
    common: null,
    nextCommonOn: null,
    nextMediationOn: null,
    restUntil: {},
    mergeOffer: null,
  });
}

export function tellStory(world: World, data: GameData, episode: Omit<CurvaEpisode, 'date'>): void {
  const { story } = curvaState(world);
  story.push({ date: world.date, ...episode });
  const excess = story.length - data.balance.curva.keep.episodes;
  if (excess > 0) story.splice(0, excess);
}

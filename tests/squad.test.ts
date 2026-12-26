/** Every club has at least a full eleven, and matches name the footballers involved. */
import i18next from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';
import { createWorld } from '@/core/world';
import { initI18n } from '@/i18n';
import { ANONYMOUS_KEY, buildChronicle, type ChronicleContext, type ChronicleLine } from '@/sim/football/chronicle';
import { engineConfig, liveSetupFor } from '@/sim/football/day';
import { simulateLiveMatch } from '@/sim/football/liveEngine';
import { allMatches } from '@/sim/football/state';
import { realData } from './helpers';

const data = realData();
const world = createWorld(7, data);
let lines: ChronicleLine[] = [];

beforeAll(async () => {
  await initI18n('it');
  const footballers = Object.fromEntries(Object.values(world.footballers).map((f) => [f.id, { name: f.lastName }]));
  const cfg = engineConfig(data);
  const matches = [...allMatches(world)].filter((l) => l.kind === 'league').slice(0, 150);
  lines = matches.flatMap((loc) => {
    const ctx: ChronicleContext = {
      matchId: loc.match.id,
      followedSide: 'home',
      followedClubId: loc.match.home,
      club: 'A',
      opponent: 'B',
      weather: { opening: 'cloudy', rain: false, cold: false, heat: false, wind: false },
      footballers,
      text: data.text,
      cfg: data.balance.chronicle,
    };
    return buildChronicle(simulateLiveMatch(cfg, liveSetupFor(world, data, loc, true)).events, ctx);
  });
});

describe('squads', () => {
  it('every club has at least eleven footballers who can fill a line-up', () => {
    const short: string[] = [];
    for (const club of Object.values(world.clubs)) {
      const count = { GK: 0, DF: 0, MF: 0, FW: 0 };
      for (const id of club.footballerIds) count[world.footballers[id]!.position] += 1;
      const total = club.footballerIds.length;
      if (total < 11 || count.GK < 1 || count.DF < 3 || count.MF < 3 || count.FW < 1)
        short.push(`${club.id}: ${total} ${JSON.stringify(count)}`);
    }
    expect(short.slice(0, 3)).toEqual([]);
  });

  it('every goal and card in the match summary has a name (own goals apart)', () => {
    const entries = lines.flatMap((l) => (l.tab ? [l.tab] : []));
    const unnamed = entries.filter((e) => e.name === null && !(e.type === 'goal' && e.ownGoal));
    expect(entries.length).toBeGreaterThan(100);
    expect(unnamed.length).toBe(0);
  });

  it('own goals still happen', () => {
    expect(lines.some((l) => l.tab?.type === 'goal' && l.tab.ownGoal)).toBe(true);
  });

  it('the chronicle never says "a player" (own goals apart)', () => {
    const anonymous = String(i18next.t(ANONYMOUS_KEY));
    const unnamed = lines.filter(
      (l) => !l.key.includes('.ownGoal.') && String(i18next.t(l.key, l.params)).includes(anonymous),
    );
    expect([...new Set(unnamed.map((l) => l.key.split('.').slice(1, 3).join('.')))].sort()).toEqual([]);
  });
});

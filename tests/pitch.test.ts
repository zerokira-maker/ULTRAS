import { describe, expect, it } from 'vitest';
import { createWorld } from '@/core/world';
import { advance, attackingRight, currentScene, onScreen, enterScene, onPitch, PITCH, sceneOf, settled, shirts } from '@/render/pitch';
import { buildChronicle, type ChronicleLine } from '@/sim/football/chronicle';
import { engineConfig, liveSetupFor } from '@/sim/football/day';
import { simulateLiveMatch } from '@/sim/football/liveEngine';
import { allMatches } from '@/sim/football/state';
import { nextDelay, initialPlayback, pauseFor, playbackReducer } from '@/ui/screens/match/logic';
import { realData } from './helpers';

const data = realData();
const world = createWorld(7, data);
const matches: ChronicleLine[][] = [...allMatches(world)]
  .filter((l) => l.kind === 'league')
  .slice(0, 60)
  .map((loc) => {
    const s = simulateLiveMatch(engineConfig(data), liveSetupFor(world, data, loc, true));
    return buildChronicle(s.events, {
      matchId: s.matchId,
      followedSide: 'home',
      followedClubId: s.home.clubId,
      club: 'A',
      opponent: 'B',
      weather: { opening: 'cloudy', rain: false, cold: false, heat: false, wind: false },
      footballers: {},
      text: data.text,
      cfg: data.balance.chronicle,
    });
  });
const lines = matches.flat();

describe('2D pitch', () => {
  it('stages goals in the right net, and ignores lines that are not about the ball', () => {
    const goals = lines.filter((l) => l.eventKind === 'goal');
    expect(goals.length).toBeGreaterThan(50);
    for (const g of goals) {
      const x = sceneOf(g)!.around.x;
      if (g.side === 'home') expect(x).toBeGreaterThan(PITCH.length);
      else expect(x).toBeLessThan(0);
    }
    const quiet = lines.filter((l) => l.kind === 'colour' || l.eventKind === 'crowd' || l.eventKind === 'card');
    expect(quiet.length).toBeGreaterThan(0);
    for (const l of quiet) expect(sceneOf(l)).toBeNull();
  });

  it('the ball reaches the scene and everybody stays around the pitch', () => {
    for (const shown of matches.slice(0, 5)) {
      const full = { home: 11, away: 11 };
      let state = settled(currentScene([]), full);
      shown.forEach((line) => {
        const scene = sceneOf(line);
        if (!scene) return;
        state = enterScene(state, scene);
        let reached = false;
        for (let f = 0; f < 60 * 5; f++) {
          state = advance(state, scene, full, 1 / 60);
          reached ||= state.step >= scene.path.length;
        }
        expect(reached).toBe(true);
        for (const p of [...state.home, ...state.away, state.ball]) {
          expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
          expect(p.x).toBeGreaterThan(-3);
          expect(p.x).toBeLessThan(PITCH.length + 3);
          expect(p.y).toBeGreaterThan(-3);
          expect(p.y).toBeLessThan(PITCH.width + 3);
        }
      });
    }
  });

  it('the followed club attacks to the right, and the sides change ends after each half', () => {
    for (const followed of ['home', 'away'] as const) {
      const rival = followed === 'home' ? 'away' : 'home';
      for (const p of ['pre', 'H1', 'HT', 'ET1', 'ETHT'] as const) expect(attackingRight(p, followed)).toBe(followed);
      for (const p of ['H2', 'ETB', 'ET2', 'PENS', 'FT'] as const) expect(attackingRight(p, followed)).toBe(rival);
    }
    // On screen the goals end up in the net the scorers are attacking.
    for (const g of lines.filter((l) => l.eventKind === 'goal')) {
      const right = attackingRight(g.period, 'away');
      const x = onScreen(sceneOf(g)!.around, right).x;
      if (g.side === right) expect(x).toBeGreaterThan(PITCH.length);
      else expect(x).toBeLessThan(0);
    }
  });

  it('in the shoot-out both sides kick at the same goal, with the right goalkeeper in it', () => {
    const full = { home: 11, away: 11 };
    const kick = (side: 'home' | 'away', scored: boolean): ChronicleLine =>
      ({
        ...lines[0],
        id: `${side}.${scored}`,
        eventKind: 'shootoutKick',
        period: 'PENS',
        side,
        shot: { outcome: scored ? 'goal' : 'saved', penalty: true },
      }) as ChronicleLine;
    let state = settled(currentScene([]), full);
    for (const line of [kick('home', true), kick('away', true), kick('home', false), kick('away', false)]) {
      const scene = sceneOf(line)!;
      state = enterScene(state, scene);
      let atKick: typeof state | null = null;
      // The pause owed to a kick at 1x: everything has to fit in it.
      for (let f = 0; f < 60 * 3.2; f++) {
        const next = advance(state, scene, full, 1 / 60);
        if (state.step === 1 && !atKick) atKick = state;
        state = next;
      }
      expect(state.step).toBe(scene.path.length);
      if (line.shot?.outcome === 'goal') expect(state.ball.x).toBeGreaterThan(PITCH.length);
      const [kickers, keepers] = line.side === 'home' ? [atKick!.home, atKick!.away] : [atKick!.away, atKick!.home];
      const spot = scene.path[0]!;
      expect(Math.min(...kickers.slice(1).map((p) => Math.hypot(p.x - spot.x, p.y - spot.y)))).toBeLessThan(3);
      expect(keepers[0]!.x).toBeGreaterThan(100);
      expect(kickers[0]!.x).toBeLessThan(95);
    }
  });

  it('a sending-off leaves the side a man down', () => {
    const red = { ...lines[0], tab: { type: 'card', side: 'away', name: null, color: 'red' } } as ChronicleLine;
    const count = onPitch([red]);
    expect(count).toEqual({ home: 11, away: 10 });
    const scene = currentScene([]);
    const next = advance(settled(scene, { home: 11, away: 11 }), scene, count, 1 / 60);
    expect([next.home.length, next.away.length]).toEqual([11, 10]);
  });

  it('gives the two sides shirts that can be told apart', () => {
    expect(shirts(['#1E71B8', '#000000'], ['#1B3A6B', '#A21C26']).away).toBe('#A21C26');
    expect(shirts(['#FFFFFF', '#000000'], ['#FFFFFF', '#EEEEEE']).away).toBe('#111111');
  });
});

describe('match pace', () => {
  const pacing = data.balance.chronicle.pacing;
  const minutes = (speed: '1' | '2' | '4') =>
    lines.reduce((ms, l) => ms + pauseFor(pacing, l.weight, speed), 0) / matches.length / 60_000;

  it('a match lasts about four minutes at 1x, two at 2x, one at 4x', () => {
    expect(minutes('1')).toBeGreaterThan(3.5);
    expect(minutes('1')).toBeLessThan(5);
    expect(minutes('2')).toBeCloseTo(minutes('1') / 2, 1);
    expect(minutes('4')).toBeCloseTo(minutes('1') / 4, 1);
  });

  it('events fetched once they are due do not wait for the same pause twice', () => {
    const [a, b, c] = lines as [ChronicleLine, ChronicleLine, ChronicleLine];
    let s = playbackReducer(initialPlayback(), { type: 'enqueue', lines: [a], lastSeq: a.seq, finished: false });
    s = playbackReducer(s, { type: 'next' });
    expect(nextDelay(s, pacing)).toBe(pauseFor(pacing, a.weight, '1'));
    s = playbackReducer(s, {
      type: 'enqueue',
      lines: [{ ...b, seq: a.seq + 1 }, { ...c, seq: a.seq + 2 }],
      lastSeq: a.seq + 2,
      finished: false,
      due: true,
    });
    expect(nextDelay(s, pacing)).toBe(0);
    s = playbackReducer(s, { type: 'next' });
    expect(nextDelay(s, pacing)).toBe(pauseFor(pacing, b.weight, '1'));
  });
});

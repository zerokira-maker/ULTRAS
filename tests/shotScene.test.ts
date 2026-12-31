import { describe, expect, it } from 'vitest';
import { createWorld } from '@/core/world';
import { PRESENTATION } from '@/data/presentation';
import { VIEW } from '@/render/camera';
import type { Cue } from '@/render/director';
import { GOAL, MIDDLE, PITCH } from '@/render/pitch';
import { Show } from '@/render/show';
import type { ShotMode } from '@/render/shotScene';
import { buildChronicle, type ChronicleLine } from '@/sim/football/chronicle';
import { engineConfig, liveSetupFor } from '@/sim/football/day';
import { simulateLiveMatch } from '@/sim/football/liveEngine';
import { getMatchStage, type MatchStageView } from '@/sim/football/stageView';
import { allMatches } from '@/sim/football/state';
import { play } from '@/ui/screens/match/logic';
import { realData } from './helpers';

const data = realData();
const world = createWorld(7, data);
const pacing = data.balance.chronicle.pacing;
const matches = [...allMatches(world)]
  .filter((l) => l.kind === 'league')
  .slice(0, 8)
  .map((loc): { view: MatchStageView; lines: ChronicleLine[] } => {
    const s = simulateLiveMatch(engineConfig(data), liveSetupFor(world, data, loc, true));
    const lines = buildChronicle(s.events, {
      matchId: s.matchId, followedSide: 'home', followedClubId: s.home.clubId, club: 'A', opponent: 'B',
      weather: { opening: 'cloudy', rain: false, cold: false, heat: false, wind: false },
      footballers: {}, text: data.text, cfg: data.balance.chronicle,
    });
    return { view: getMatchStage(world, data, PRESENTATION.formations, s.matchId)!, lines };
  });

/** Plays a match to its end; `onShot` = what is done while a shot is on. */
function run(m: (typeof matches)[number], mode: ShotMode, onShot: (show: Show, line: ChronicleLine) => void, onTick?: (show: Show) => void) {
  const show = new Show(m.view, 'home', PRESENTATION, pacing, { still: false, effects: 1 });
  show.shots = mode;
  const told: string[] = [];
  const cues: Cue['kind'][] = [];
  show.onCue = (cue) => {
    cues.push(cue.kind);
    if (cue.kind === 'reveal') told.push(cue.line.id);
  };
  let next = 0;
  const queue = () => {
    const line = m.lines[next];
    return line ? ([line, m.lines[++next] ?? null] as const) : null;
  };
  for (;;) {
    play(show, 1 / 60 + 1e-9, () => 1, queue, () => onTick?.(show));
    if (show.frozen) onShot(show, show.line!);
    if (show.over && next >= m.lines.length) break;
  }
  const { stage } = show;
  return { told, cues, end: [stage.now, stage.t, stage.ball.x, stage.ball.y, ...stage.all.flatMap((b) => [b.x, b.y])] };
}
const isMine = (l: ChronicleLine) => l.shot !== undefined && l.side === 'home' && l.weight >= PRESENTATION.stage.slowFromWeight && !(l.tab?.type === 'goal' && l.tab.ownGoal);

describe('shot view', () => {
  it('while a shot is on the match stands still; at its end and when skipped it goes on from the same point', () => {
    let shots = 0;
    for (const m of matches) {
      const none = run(m, 'never', () => expect.unreachable());
      const watch = (skipAt: number) => (show: Show, line: ChronicleLine) => {
        shots++;
        expect(isMine(line)).toBe(true);
        const { stage, shot } = show;
        const before = [stage.now, stage.t, stage.ball.x, stage.ball.y];
        let revealed = -1;
        const { onCue } = show;
        show.onCue = (cue, spot) => {
          onCue?.(cue, spot);
          if (cue.kind === 'reveal') revealed = shot.time;
          else if (cue.kind !== 'strike' && cue.kind !== 'pass') expect(shot.time >= shot.outcomeTime || shot.time >= skipAt).toBe(true);
        };
        let seconds = 0;
        while (show.frozen) {
          // The clock of the match asks for more time: nothing moves.
          expect(play(show, 0.5, () => 1, () => expect.unreachable())).toBe(0);
          expect([stage.now, stage.t, stage.ball.x, stage.ball.y]).toEqual(before);
          show.playShot(1 / 60);
          seconds += 1 / 60;
          if (seconds >= skipAt) show.skipShot();
        }
        expect([stage.now, stage.t, stage.ball.x, stage.ball.y]).toEqual(before);
        // Told once it is seen, or when it is skipped.
        expect(revealed).toBeGreaterThanOrEqual(Math.min(skipAt - 0.05, shot.outcomeTime));
        if (skipAt > 9) {
          expect(seconds).toBeGreaterThan(4);
          expect(seconds).toBeLessThan(6);
        }
        show.onCue = onCue;
      };
      for (const skipAt of [99, 1]) {
        const seen = run(m, 'always', watch(skipAt));
        expect(seen.told).toEqual(none.told);
        expect(seen.cues).toEqual(none.cues);
        expect(seen.end).toEqual(none.end);
      }
    }
    expect(shots).toBeGreaterThan(12);
  });

  it('shows the shots of our side that matter, or only goals and penalties', () => {
    for (const m of matches) {
      const lines = (mode: ShotMode) => {
        const seen: string[] = [];
        run(m, mode, (show, line) => {
          seen.push(line.id);
          show.skipShot();
        });
        return seen;
      };
      const mine = m.lines.filter(isMine);
      expect(lines('always')).toEqual(mine.map((l) => l.id));
      expect(lines('goals')).toEqual(mine.filter((l) => l.shot?.outcome === 'goal' || l.shot?.penalty).map((l) => l.id));
    }
  });

  it('tells the shot of the pitch: a ball in the goal is a goal, and only that', () => {
    for (const m of matches) {
      run(m, 'always', (show, line) => {
        const { shot } = show;
        expect(shot.shooter).toBeGreaterThanOrEqual(0);
        expect(shot.bodies[shot.shooter]!.side).toBe('home');
        expect(shot.outcome === 'goal').toBe(line.shot?.outcome === 'goal');
        const y = Math.abs(shot.ballY[shot.last]! - MIDDLE);
        const inside = shot.ballX[shot.last]! > PITCH.length - 0.2 && y < GOAL.half - 0.05 && shot.ballZ[shot.last]! < GOAL.height - 0.05;
        if (shot.outcome === 'goal') expect(inside).toBe(true);
        if (shot.outcome === 'miss') expect(inside).toBe(false);
        while (show.frozen) {
          show.playShot(1 / 60);
          if (shot.outcome !== 'goal' && Math.abs(shot.ball.y - MIDDLE) < GOAL.half - 0.2 && shot.ball.z < GOAL.height - 0.1) expect(shot.ball.x).toBeLessThan(PITCH.length + 0.05);
        }
      });
    }
  });
});

describe('camera of the pitch', () => {
  it('keeps the ball in the picture and never jerks', () => {
    const cut = { fastest: 0, zoom: 0, out: 0, ticks: 0 };
    for (const m of matches.slice(0, 5)) {
      let before = { x: 0, y: 0, z: 0, set: false };
      run(m, 'never', () => undefined, ({ camera, stage }) => {
        const jumped = stage.line?.eventKind === 'periodStart' && stage.t < 60;
        const v = { x: camera.x - camera.px, y: camera.y - camera.py, z: camera.zoom - camera.pzoom, set: !jumped };
        if (before.set && v.set) {
          cut.fastest = Math.max(cut.fastest, Math.hypot(v.x - before.x, v.y - before.y));
          cut.zoom = Math.max(cut.zoom, Math.abs(v.z - before.z));
        }
        before = v;
        cut.ticks++;
        // After a goal or a save it stays on who made it.
        if (stage.view === 'goal' || stage.t - stage.revealAt < 70) return;
        const { ball } = stage;
        const inPitch = ball.x > 0 && ball.x < PITCH.length && ball.y > 0 && ball.y < PITCH.width;
        if (inPitch && (Math.abs(ball.x - camera.x) > VIEW.width / camera.zoom / 2 || Math.abs(ball.y - camera.y) > VIEW.height / camera.zoom / 2)) cut.out++;
      });
    }
    // Change of speed in one tick (m, share of zoom), and share of the time without the ball.
    expect(cut.fastest).toBeLessThan(0.2);
    expect(cut.zoom).toBeLessThan(0.002);
    expect(cut.out / cut.ticks).toBeLessThan(0.005);
  });
});

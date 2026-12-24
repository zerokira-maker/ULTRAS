import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChronicleLine } from '@/sim/football/chronicle';
import type { Side } from '@/sim/football/liveTypes';
import type { ClubRef } from '@/sim/football/views';
import { advance, attackingRight, currentScene, enterScene, onPitch, ringOf, settled, shirts, type PitchState } from '@/render/pitch';
import { clockOf } from './logic';
import { drawPitch } from '@/render/pitchCanvas';
import mstyles from './match.module.css';

/** Longest step of one frame (s): after a hidden tab the animation resumes instead of jumping. */
const MAX_FRAME = 0.05;

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The match on a small 2D pitch, staged from the chronicle lines shown so far. */
export function PitchView({
  shown,
  home,
  away,
  followedSide,
  running,
  speed,
}: {
  shown: readonly ChronicleLine[];
  home: ClubRef;
  away: ClubRef;
  followedSide: Side;
  /** False while the match is paused: the picture freezes. */
  running: boolean;
  /** Playback speed (1, 2, 4). */
  speed: number;
}) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useMemo(() => currentScene(shown), [shown]);
  const count = useMemo(() => onPitch(shown), [shown]);
  const colours = useMemo(() => shirts(home.colors, away.colors), [home.colors, away.colors]);
  const right = attackingRight(clockOf(shown).period, followedSide);
  const [toRight, toLeft] = right === 'home' ? [home, away] : [away, home];
  const left: Side = right === 'home' ? 'away' : 'home';
  const state = useRef<PitchState | null>(null);
  const staged = useRef<string | null>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const still = reducedMotion();
    if (state.current === null || still) state.current = settled(scene, count);
    else if (staged.current !== scene.id) state.current = enterScene(state.current, scene);
    staged.current = scene.id;

    const draw = () => {
      const ratio = window.devicePixelRatio || 1;
      const { clientWidth: w, clientHeight: h } = el;
      if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
        el.width = Math.round(w * ratio);
        el.height = Math.round(h * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (state.current) drawPitch(ctx, w, h, state.current, colours, right);
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(el);

    let frame = 0;
    if (running && !still) {
      let last = performance.now();
      const loop = (now: number) => {
        const dt = Math.min(MAX_FRAME, Math.max(0, (now - last) / 1000)) * speed;
        last = now;
        if (state.current) state.current = advance(state.current, scene, count, dt);
        draw();
        frame = requestAnimationFrame(loop);
      };
      frame = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [scene, count, colours, right, running, speed]);

  return (
    <div className={mstyles.pitch} data-testid="pitch">
      <canvas ref={canvas} role="img" aria-label={t('liveMatch.pitchLabel', { right: toRight.name, left: toLeft.name })} />
      <div className={mstyles.pitchLegend} aria-hidden="true">
        <span>
          <i style={{ background: colours[right], borderColor: ringOf(colours[right]) }} /> {toRight.shortName} →
        </span>
        <span>
          ← {toLeft.shortName} <i style={{ background: colours[left], borderColor: ringOf(colours[left]) }} />
        </span>
      </div>
    </div>
  );
}

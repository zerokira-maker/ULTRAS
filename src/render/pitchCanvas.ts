/** Draws a pitch state (pitch.ts) on a canvas. Plain Canvas 2D, no engine. */
import type { Side } from '@/sim/football/liveTypes';
import { onScreen, PITCH, ringOf, type PitchState, type Point } from './pitch';

/** Metres around the lines, so that the goals and a ball gone out stay visible. */
const MARGIN = 3;
const GRASS = '#1f4d31';
const LINES = 'rgb(255 255 255 / 0.45)';

export function drawPitch(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: PitchState,
  colours: Record<Side, string>,
  /** Side attacking to the right. */
  right: Side,
): void {
  const scale = Math.min(width / (PITCH.length + 2 * MARGIN), height / (PITCH.width + 2 * MARGIN));
  const left = (width - PITCH.length * scale) / 2;
  const top = (height - PITCH.width * scale) / 2;
  const x = (m: number) => left + m * scale;
  const y = (m: number) => top + m * scale;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = GRASS;
  ctx.fillRect(x(-MARGIN), y(-MARGIN), (PITCH.length + 2 * MARGIN) * scale, (PITCH.width + 2 * MARGIN) * scale);

  ctx.strokeStyle = LINES;
  ctx.lineWidth = Math.max(1, scale * 0.2);
  const box = (bx: number, by: number, w: number, h: number) => ctx.strokeRect(x(bx), y(by), w * scale, h * scale);
  box(0, 0, PITCH.length, PITCH.width);
  ctx.beginPath();
  ctx.moveTo(x(PITCH.length / 2), y(0));
  ctx.lineTo(x(PITCH.length / 2), y(PITCH.width));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x(PITCH.length / 2), y(PITCH.width / 2), 9.15 * scale, 0, Math.PI * 2);
  ctx.stroke();
  for (const [area, w] of [
    [16.5, 40.3],
    [5.5, 18.3],
  ] as const) {
    box(0, (PITCH.width - w) / 2, area, w);
    box(PITCH.length - area, (PITCH.width - w) / 2, area, w);
  }
  box(-2, PITCH.width / 2 - 3.66, 2, 7.32);
  box(PITCH.length, PITCH.width / 2 - 3.66, 2, 7.32);

  const dot = (at: Point, radius: number, fill: string, ring: string) => {
    const p = onScreen(at, right);
    ctx.beginPath();
    ctx.arc(x(p.x), y(p.y), radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = ring;
    ctx.stroke();
  };
  ctx.lineWidth = Math.max(1, scale * 0.3);
  const radius = Math.max(4, scale * 1.35);
  for (const p of state.home) dot(p, radius, colours.home, ringOf(colours.home));
  for (const p of state.away) dot(p, radius, colours.away, ringOf(colours.away));
  dot(state.ball, Math.max(3, scale * 0.85), '#ffffff', '#0d1016');
}

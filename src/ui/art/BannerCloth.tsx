import { memo, useId } from 'react';
import { inkOn, legible, pick, share } from './color';

/** How the two colours of the club sit on the cloth. */
const FIELDS = {
  bands: 'M0 0h120v12H0ZM0 52h120v12H0Z',
  sides: 'M0 0h14v64H0ZM106 0h14v64h-14Z',
  foot: 'M0 50h120v14H0Z',
  corner: 'M0 0h30L0 30ZM120 64H90l30-30Z',
} as const;

/** Words of a name on at most two lines, the longest line as short as possible. */
function linesOf(name: string): string[] {
  const words = name.split(' ');
  if (words.length < 2 || name.length <= 9) return [name];
  let best = [name];
  let width = name.length;
  for (let i = 1; i < words.length; i++) {
    const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const w = Math.max(...two.map((l) => l.length));
    if (w < width) [best, width] = [two, w];
  }
  return best;
}

/** The lower edge the fire has left: always the same for the same pezza. */
function burnedEdge(id: string): string {
  let d = 'M0 0H120';
  for (let i = 8; i >= 0; i--) d += `L${i * 15} ${(18 + share(id, `edge${i}`) * 34).toFixed(1)}`;
  return `${d}Z`;
}

/** A stolen pezza in the colours of its club, whole or what the fire has left of it. Drawn in code, no real sign. */
export const BannerCloth = memo(function BannerCloth({
  id,
  name,
  colors,
  burned = false,
  width = 200,
}: {
  id: string;
  name: string;
  colors: readonly [string, string];
  burned?: boolean;
  width?: number;
}) {
  const clip = useId();
  const [first, second] = colors;
  const field = FIELDS[pick(id, 'cloth', Object.keys(FIELDS) as (keyof typeof FIELDS)[])];
  const ink = legible(first, [second], inkOn(first), 3.8);
  const lines = linesOf(name);
  const size = Math.min(lines.length > 1 ? 15 : 20, 150 / Math.max(...lines.map((l) => l.length)));
  const edge = burnedEdge(id);
  return (
    <svg width={width} height={(width * 72) / 128} viewBox="-4 -4 128 72" aria-hidden="true" data-burned={burned || undefined}>
      <clipPath id={clip}>
        <path d={burned ? edge : 'M0 0h120v64H0Z'} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <path d="M0 0h120v64H0Z" fill={first} />
        <path d={field} fill={second} />
        <g fill={ink} fontFamily="Impact, 'Arial Narrow', sans-serif" fontWeight="700" fontSize={size} textAnchor="middle">
          {lines.map((l, i) => (
            <text key={i} x="60" y={32 + size * 0.36 + (i - (lines.length - 1) / 2) * size * 1.15} stroke={first} strokeWidth="2.5" paintOrder="stroke">
              {l}
            </text>
          ))}
        </g>
        {/* Folds of the cloth. */}
        <path d="M30 0h8v64h-8ZM78 0h10v64H78Z" fill="#000" opacity=".1" />
        {burned && <path d="M0 0h120v64H0Z" fill="#17120f" opacity=".62" />}
      </g>
      <path
        d={burned ? edge : 'M0 0h120v64H0Z'}
        fill="none"
        stroke={burned ? '#c8622a' : '#aeb5c4'}
        strokeWidth={burned ? 1.6 : 1.2}
        strokeLinejoin="round"
      />
      {burned && <path d="M22 62h3M48 64h2M71 61h3M94 63h3" stroke="#8b8f99" strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
});

import { memo } from 'react';
import { share } from './color';

/*
 * The night of a match seen from the back of the curva: floodlights, the stand in front, flags and the last rows.
 * One path for each row, placed by hash: always the same picture, and nothing to work out while it is on screen.
 */
const W = 1280;

/** Heads and shoulders from behind; some with an arm up. */
function row(name: string, y: number, step: number, size: number): string {
  let d = '';
  for (let i = -1; i * step < W + step; i += 1) {
    const id = `${name}${i}`;
    const x = i * step + share(id, 'x') * step * 0.35;
    const top = y + share(id, 'y') * size * 0.5;
    const r = size * (0.42 + share(id, 'r') * 0.06);
    const w = size * (1.02 + share(id, 'w') * 0.16);
    d += `M${x - r} ${top}a${r} ${r * 1.15} 0 0 1 ${r * 2} 0v${r * 0.5}a${r} ${r} 0 0 1-${r * 2} 0Z`;
    d += `M${x - w} ${top + size * 3}V${top + size * 1.7}q0-${size * 0.7} ${size * 0.7}-${size * 0.75}h${w * 2 - size * 1.4}q${size * 0.7} ${size * 0.05} ${size * 0.7} ${size * 0.75}V${top + size * 3}Z`;
    const arm = share(id, 'arm');
    if (arm < 0.34) {
      const side = arm < 0.17 ? -1 : 1;
      const sx = x + side * w * 0.8;
      d += `M${sx - size * 0.17} ${top + size * 1.6}L${sx + side * size * 0.32 - size * 0.14} ${top - size * 0.95}a${size * 0.17} ${size * 0.17} 0 0 1 ${size * 0.34} 0L${sx + size * 0.25} ${top + size * 1.6}Z`;
    }
  }
  return d.replace(/\d+\.\d+/g, (n) => Number(n).toFixed(1)).replace(/--/g, '');
}

const ROWS = [
  { d: row('c', 520, 34, 17), fill: '#232c40' },
  { d: row('b', 575, 48, 25), fill: '#182031' },
  { d: row('a', 640, 70, 37), fill: '#0c1018' },
];

/** The people of the stand in front, as dots of light. */
const FAR = Array.from({ length: 230 }, (_, i) => {
  const line = i % 5;
  return `M${(120 + ((i * 1040) / 230 + share(`f${i}`, 'x') * 8)).toFixed(0)} ${372 + line * 9}h.1`;
}).join('');

const FLAGS = [
  { x: 196, y: 560, h: 270, w: 150, a: 'var(--accent)', b: '#e8e8ea' },
  { x: 402, y: 560, h: 180, w: 96, a: '#e8e8ea', b: 'var(--accent)' },
  { x: 905, y: 560, h: 205, w: 108, a: '#e8e8ea', b: 'var(--accent)' },
  { x: 1092, y: 560, h: 290, w: 156, a: 'var(--accent)', b: '#e8e8ea' },
];

export const StadiumHero = memo(function StadiumHero({ className }: { className?: string | undefined }) {
  return (
    <svg className={className} viewBox="0 0 1280 720" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="hero-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b0e14" />
          <stop offset=".55" stopColor="#1a2436" />
        </linearGradient>
        <linearGradient id="hero-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#dbe6ff" stopOpacity=".3" />
          <stop offset="1" stopColor="#dbe6ff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M0 0h1280v720H0Z" fill="url(#hero-sky)" />
      <path d="M150 128 20 470h520ZM1130 128 740 470h520Z" fill="url(#hero-beam)" />
      {/* the stand in front, the pitch */}
      <path d="M60 352h1160l60 78H0Z" fill="#222c40" />
      <path d="M40 334h1200v18H40Z" fill="#111722" />
      <path d={FAR} stroke="#8fa3c8" strokeWidth="4" strokeLinecap="round" opacity=".45" />
      <path d="M0 430h1280v170H0Z" fill="#24523a" />
      <path d="M0 430h1280v24H0ZM0 486h1280v36H0Z" fill="#2a5f43" />
      <path d="M640 430v170M560 430a80 18 0 0 0 160 0" fill="none" stroke="#dfe9e2" strokeWidth="2.5" opacity=".55" />
      {/* floodlights */}
      {[150, 1130].map((x) => (
        <g key={x}>
          <path d={`M${x - 5} 150h10l8 200h-26Z`} fill="#0e131c" />
          <path d={`M${x - 58} 84h116a6 6 0 0 1 6 6v56a6 6 0 0 1-6 6H${x - 58}a6 6 0 0 1-6-6V90a6 6 0 0 1 6-6Z`} fill="#2a3448" />
          <path d={[0, 1, 2].map((r) => [0, 1, 2, 3, 4].map((c) => `M${x - 44 + c * 22} ${100 + r * 18}h.1`).join('')).join('')} stroke="#f4f7ff" strokeWidth="12" strokeLinecap="round" />
        </g>
      ))}
      <path d={ROWS[0]!.d} fill={ROWS[0]!.fill} />
      {FLAGS.map((f) => {
        const top = f.y - f.h;
        const h = f.w * 0.62;
        const wave = (y: number) => `C${f.x + f.w * 0.3} ${y - 16} ${f.x + f.w * 0.62} ${y + 18} ${f.x + f.w} ${y - 4}`;
        const back = (y: number) => `C${f.x + f.w * 0.62} ${y + 18} ${f.x + f.w * 0.3} ${y - 16} ${f.x} ${y}`;
        return (
          <g key={f.x}>
            <path d={`M${f.x} ${f.y + 60}V${top - 8}`} stroke="#0c1018" strokeWidth="5" strokeLinecap="round" />
            <path d={`M${f.x} ${top}${wave(top)}V${top + h - 4}${back(top + h)}Z`} fill={f.a} />
            <path d={`M${f.x} ${top + h / 3}${wave(top + h / 3)}V${top + (h * 2) / 3 - 4}${back(top + (h * 2) / 3)}Z`} fill={f.b} />
            <path d={`M${f.x} ${top}${wave(top)}V${top + h - 4}${back(top + h)}Z`} fill="#0b0e14" opacity=".28" />
          </g>
        );
      })}
      <path d={ROWS[1]!.d} fill={ROWS[1]!.fill} />
      <path d={ROWS[2]!.d} fill={ROWS[2]!.fill} />
    </svg>
  );
});

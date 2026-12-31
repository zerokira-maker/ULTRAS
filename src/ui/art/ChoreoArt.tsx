import { memo } from 'react';
import type { ChoreographyKind } from '@/data/schemas/matchday';
import { clubColors } from './ClubCrest';
import { pick, share } from './color';

/*
 * What a choreography looks like in the stand, in the colours of the club: 128x72, one drawing for each kind.
 * The stand behind is grey-blue, so that black, dark blue and white can all be told from it.
 */
const W = 128;
const H = 72;
const grid = (cols: number, rows: number) =>
  Array.from({ length: cols * rows }, (_, i) => ({ c: i % cols, r: Math.floor(i / cols) }));

/** Rows of heads. */
const HEADS = grid(16, 7)
  .map(({ c, r }) => `M${4 + c * 8 + (r % 2) * 4} ${8 + r * 10}h.1`)
  .join('');

type Pair = readonly [string, string];

/** Cards held up: the picture is made by which of the two colours each one has. */
const PATTERNS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => Math.abs(x) + Math.abs(y) * 1.5 < 6,
  (x) => Math.floor((x + 8) / 3) % 2 === 0,
  (x, y) => Math.floor((x + y + 16) / 4) % 2 === 0,
  (_, y) => Math.abs(y) < 1.5,
];

function Cards({ id, colors, halves, from = 0, to = 16 }: { id: string; colors: Pair; halves: boolean; from?: number; to?: number }) {
  const shape = pick(id, 'pattern', PATTERNS);
  return (
    <>
      {grid(16, 8)
        .filter(({ c }) => c >= from && c < to)
        .map(({ c, r }) => {
          const first = halves ? c < 8 : shape(c - 7.5, r - 3.5);
          return <rect key={`${c}-${r}`} x={2.5 + c * 7.75} y={4 + r * 8} width="6.75" height="7" rx="1" fill={colors[first ? 0 : 1]} />;
        })}
    </>
  );
}

function Flag({ x, y, w, colors }: { x: number; y: number; w: number; colors: Pair }) {
  const h = w * 0.64;
  return (
    <g>
      <path d={`M${x} ${y - 1}v${h + w * 0.55}`} stroke="#12151b" strokeWidth={Math.max(1, w / 16)} strokeLinecap="round" />
      <path d={`M${x} ${y}q${w * 0.25} ${-w * 0.12} ${w * 0.5} 0t${w * 0.5} 0v${h / 2}q${-w * 0.25} ${w * 0.12} ${-w * 0.5} 0t${-w * 0.5} 0Z`} fill={colors[0]} />
      <path d={`M${x} ${y + h / 2}q${w * 0.25} ${-w * 0.12} ${w * 0.5} 0t${w * 0.5} 0v${h / 2}q${-w * 0.25} ${w * 0.12} ${-w * 0.5} 0t${-w * 0.5} 0Z`} fill={colors[1]} />
    </g>
  );
}

const Tarp = ({ id, colors, x, w }: { id: string; colors: Pair; x: number; w: number }) => {
  const mid = x + w / 2;
  return (
    <>
      <path d={`M${x} 9q${w / 4} 4 ${w / 2} 0t${w / 2} 0V60q${-w / 4} 4 ${-w / 2} 0t${-w / 2} 0Z`} fill={colors[0]} />
      {id.startsWith('anniversary') ? (
        <>
          <circle cx={mid} cy="35" r="17" fill="none" stroke={colors[1]} strokeWidth="4" />
          <path d={`M${mid - 6} 28h12v14h-12z`} fill={colors[1]} />
        </>
      ) : (
        <path d={`M${mid - 15} 19h30v15q0 12-15 18-15-6-15-18Z`} fill={colors[1]} />
      )}
    </>
  );
};

function Picture({ id, kind, colors }: { id: string; kind: ChoreographyKind; colors: Pair }) {
  switch (kind) {
    case 'mosaic':
      return <Cards id={id} colors={colors} halves={id.startsWith('two')} />;
    case 'scarves':
      return grid(6, 5).map(({ c, r }) => (
        <g key={`${c}-${r}`} transform={`translate(${2 + c * 21 + (r % 2) * 5} ${7 + r * 13})`}>
          <rect width="17" height="6" rx="1" fill={colors[0]} />
          <path d="M4 0h3v6H4zM10 0h3v6h-3z" fill={colors[1]} />
        </g>
      ));
    case 'flags': {
      const sectors = id.startsWith('sector');
      return grid(8, 4).map(({ c, r }) => {
        const swap = sectors ? c >= 4 !== r >= 2 : (c + r) % 2 === 1;
        const one = colors[swap ? 1 : 0];
        return <Flag key={`${c}-${r}`} x={5 + c * 15.5} y={5 + r * 17 + share(`${c}${r}`, 'y') * 2} w={11} colors={[one, one]} />;
      });
    }
    case 'bigFlags':
      return [8, 48, 88].map((x, i) => <Flag key={x} x={x} y={10 + (i % 2) * 12} w={34} colors={i % 2 ? [colors[1], colors[0]] : colors} />);
    case 'tarp':
      return <Tarp id={id} colors={colors} x={20} w={88} />;
    case 'giantBanner':
      return (
        <>
          <rect x="4" y={id.startsWith('tribute') ? 26 : 18} width="120" height={id.startsWith('tribute') ? 20 : 36} rx="1.5" fill={colors[0]} />
          {/* words that cannot be read: what it says is not ours to write */}
          <path
            d={id.startsWith('tribute') ? 'M14 36h22m6 0h30m6 0h14m6 0h16' : 'M14 30h30m7 0h24m7 0h32M24 43h18m7 0h36m7 0h12'}
            stroke={colors[1]}
            strokeWidth={id.startsWith('tribute') ? 6 : 7}
          />
        </>
      );
    case 'colouredSmoke':
      return [10, 30, 52, 74, 96, 116].map((x, i) => (
        <g key={x} fill={colors[i % 2 ? 1 : 0]} opacity=".88">
          <circle cx={x} cy={48 - (i % 3) * 5} r="12" />
          <circle cx={x + 7} cy={33 - (i % 3) * 5} r="10" />
          <circle cx={x - 3} cy={20 - (i % 2) * 5} r="7" />
          <path d={`M${x - 2} 70v-14h4v14z`} />
        </g>
      ));
    case 'multiLevel':
      return (
        <>
          <Cards id="stripes" colors={colors} halves={false} to={4} />
          <Cards id="stripes" colors={colors} halves={false} from={12} />
          <Tarp id={id} colors={colors} x={38} w={52} />
        </>
      );
  }
}

export const ChoreoArt = memo(function ChoreoArt({ id, kind, clubId }: { id: string; kind: ChoreographyKind; clubId: string }) {
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ flex: 'none', borderRadius: 6 }} aria-hidden="true">
      <rect width={W} height={H} fill="#55617a" />
      <path d={HEADS} stroke="#434d63" strokeWidth="6" strokeLinecap="round" />
      <Picture id={id} kind={kind} colors={clubColors(clubId)} />
    </svg>
  );
});

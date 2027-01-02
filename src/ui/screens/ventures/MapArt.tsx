import { memo } from 'react';
import { share } from '../../art/color';

const STREET = 2.5;

/** Where the streets cut a side of the map: a few blocks of uneven size. */
function cuts(seed: string, axis: string, blocks: number): { from: number; to: number }[] {
  const sizes = Array.from({ length: blocks }, (_, i) => 1 + share(seed, `${axis}${i}`));
  const sum = sizes.reduce((a, b) => a + b, 0);
  let at = 0;
  return sizes.map((s) => {
    const from = at;
    at += (s / sum) * 100;
    return { from: from + STREET / 2, to: at - STREET / 2 };
  });
}

/** The quarter seen from above: blocks, streets, a park and a wide avenue. The same story has the same one. */
export const MapArt = memo(function MapArt({ seed, className }: { seed: string; className?: string | undefined }) {
  const columns = cuts(seed, 'x', 6);
  const rows = cuts(seed, 'y', 5);
  const park = Math.floor(share(seed, 'park') * columns.length * rows.length);
  const slope = share(seed, 'avenue') * 50;
  return (
    <svg className={className} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {rows.flatMap((r, j) =>
        columns.map((c, i) => {
          const n = j * columns.length + i;
          return (
            <rect
              key={n}
              x={c.from}
              y={r.from}
              width={c.to - c.from}
              height={r.to - r.from}
              fill={n === park ? '#22352b' : share(seed, `b${n}`) > 0.5 ? '#232833' : '#1f232c'}
            />
          );
        }),
      )}
      <path d={`M-5 ${25 + slope} L105 ${75 - slope}`} stroke="#161a21" strokeWidth={6} />
      <path d={`M-5 ${25 + slope} L105 ${75 - slope}`} stroke="#3a4152" strokeWidth={0.5} strokeDasharray="3 2" />
    </svg>
  );
});

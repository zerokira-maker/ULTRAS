import { memo, useId } from 'react';
import { SURFACE, inkOn, legible, pick } from './color';
import { LETTERS } from './letters';

/*
 * The crest of a club: a shield, two colours, one sign. Everything comes from the id and from the colours in the data.
 * No animals, lilies, stars, wheels, torches or laurels: they would recall real crests or politics.
 */

/** Shields on a 48 x 48 grid, never round: the round ones are the groups. */
const SHIELDS = {
  heater: 'M8 4h32a2 2 0 0 1 2 2v17c0 10.5-7 17.5-18 22C13 40.5 6 33.5 6 23V6a2 2 0 0 1 2-2Z',
  french: 'M8 4h32a2 2 0 0 1 2 2v26c0 5-3 7.5-8 8-4.5.5-7.5 2-10 5-2.5-3-5.5-4.5-10-5-5-.5-8-3-8-8V6a2 2 0 0 1 2-2Z',
  bowl: 'M8 4h32a2 2 0 0 1 2 2v20.500a18 18 0 0 1-36 0V6a2 2 0 0 1 2-2Z',
  crested: 'M24 3c4 3.2 10 4.2 16.5 3.200A1.5 1.5 0 0 1 42 7.700V24c0 10-7 16.5-18 21C13 40.5 6 34 6 24V7.700a1.5 1.5 0 0 1 1.5-1.500C14 7.2 20 6.2 24 3Z',
  pointed: 'M23 3.400a2 2 0 0 1 2 0l16 7a2 2 0 0 1 1 1.700V31a2 2 0 0 1-.8 1.600L25.2 44.600a2 2 0 0 1-2.4 0L6.8 32.600A2 2 0 0 1 6 31V12.100a2 2 0 0 1 1-1.700Z',
  waisted: 'M9 4h30a2 2 0 0 1 2 2c0 5 1.5 8 1.5 14.500C42.5 33 35 40 24 45 13 40 5.5 33 5.5 20.5 5.5 14 7 11 7 6a2 2 0 0 1 2-2Z',
} as const;
type Shield = keyof typeof SHIELDS;

type Field = 'plain' | 'pales' | 'halves' | 'hoops' | 'fess' | 'bend' | 'quarters' | 'chief' | 'chevron';

/** What is painted in the second colour, and where the sign goes: `plate` = on its own small shield. */
const FIELDS: Record<Field, { d: string; at: [x: number, y: number, size: number]; on: 'first' | 'second' | 'plate' }> = {
  plain: { d: '', at: [24, 23, 22], on: 'first' },
  pales: { d: 'M12 0h6v48h-6ZM30 0h6v48h-6ZM21 0h6v48h-6Z', at: [24, 22, 13], on: 'plate' },
  halves: { d: 'M24 0h24v48H24Z', at: [24, 22, 13], on: 'plate' },
  hoops: { d: 'M0 11h48v7H0ZM0 25h48v7H0ZM0 39h48v7H0Z', at: [24, 22, 13], on: 'plate' },
  fess: { d: 'M0 14h48v17H0Z', at: [24, 22.5, 12.5], on: 'second' },
  bend: { d: 'M-2 4 6-4 50 40l-8 8Z', at: [24, 22, 13], on: 'plate' },
  quarters: { d: 'M24 0h24v23H24ZM0 23h24v25H0Z', at: [24, 23, 13], on: 'plate' },
  chief: { d: 'M0 0h48v13.500H0Z', at: [24, 27, 18], on: 'first' },
  chevron: { d: 'M24 25 48 41v12L24 36 0 53V41Z', at: [24, 15.5, 14], on: 'first' },
};

/** Generic signs on the grid of the icons (24 x 24), as solid shapes. */
const SIGNS = {
  tower: 'M5 3h3v3h2.500V3h3v3H16V3h3v6.500l-2 2V19h2v2.500H5V19h2v-7.500l-2-2ZM12 13a2 2 0 0 0-2 2v4h4v-4a2 2 0 0 0-2-2Z',
  mountain: 'M1.5 20 9 6l3.8 6.800L15.5 9l7 11ZM9 10.4 7.2 13.800l1.8 1 1.9-.9Z',
  waves: 'M2 6.500c3.3-3 6.7-3 10 0s6.7 3 10 0v3.700c-3.3 3-6.7 3-10 0s-6.7-3-10 0ZM2 14c3.3-3 6.7-3 10 0s6.7 3 10 0v3.700c-3.3 3-6.7 3-10 0s-6.7-3-10 0Z',
  key: 'M12 1.500a5.5 5.5 0 0 1 1.9 10.700V15H18v3h-4.100v1.200H17v3h-6.800V12.200A5.5 5.5 0 0 1 12 1.500Zm0 3.200a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.600Z',
  anchor: 'M12 2a3 3 0 0 1 1.5 5.600V9H17v2.800h-3.500v6.400c2.7-.5 4.3-2.2 4.9-4.700L16.5 14l3.2-4.5 2.8 4.8-1.6-.3C20.2 19 17 21.8 12 22c-5-.2-8.2-3-8.9-8l-1.6.3 2.8-4.800L7.5 14l-1.9-.5c.6 2.5 2.2 4.2 4.9 4.700v-6.400H7V9h3.500V7.600A3 3 0 0 1 12 2Zm0 2a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z',
  bridge: 'M1.5 7h21v3.500H21V19h-3.500v-2a3 3 0 0 0-6 0v2h-3v-2a2.75 2.75 0 0 0-5.5 0v2H3v-8.500H1.500Z',
  crown: 'M3 18.5 1.8 6.500l5.7 4.300L12 4l4.5 6.8 5.7-4.300L21 18.500Z',
} as const;
type Sign = keyof typeof SIGNS;

interface CrestPlan { shield?: Shield; field?: Field; sign?: Sign | 'letters' }

/** Hand-made choices, where the id alone gives something out of place. Add a line here to change a crest. */
const CHOSEN: Record<string, CrestPlan> = {
  neapolis: { sign: 'mountain', field: 'chief' },
  venetia: { sign: 'bridge' },
  genuense: { sign: 'anchor' },
  barri: { sign: 'anchor' },
  lucchesa: { field: 'halves' },
  livornese: { sign: 'anchor' },
  pescarese: { sign: 'waves' },
  arimino: { sign: 'waves' },
  catana: { sign: 'mountain' },
  tridentina: { sign: 'mountain' },
  'alpenland-bolzano': { sign: 'mountain' },
  'dolomiti-bellunese': { sign: 'mountain' },
};

const WORDS_OUT = /^(AC|AS|FC|SC|SS|US|Calcio|Virtus|Vis)$/;

/** One letter, or two for a name of two words. Never the letters of the company form ("SS", "AC"). */
export function monogram(name: string): string {
  const words = name.split(' ').filter((w) => !WORDS_OUT.test(w));
  const use = words.length > 0 ? words : name.split(' ');
  return use.slice(0, 2).map((w) => w.normalize('NFD')[0]?.toUpperCase() ?? '').join('');
}

const SHIELD_IDS = Object.keys(SHIELDS) as Shield[];
const FIELD_IDS: readonly Field[] = ['plain', 'pales', 'pales', 'halves', 'hoops', 'fess', 'bend', 'quarters', 'chief', 'chevron'];
const SIGN_IDS: readonly (Sign | 'letters')[] = ['letters', 'letters', 'letters', 'letters', 'tower', 'key', 'crown', 'bridge'];

const FIXED = { flex: 'none' } as const;

export interface CrestProps {
  id: string;
  name: string;
  colors: readonly [string, string];
  size: number;
  /** Only where the crest is alone: next to the name it stays silent. */
  label?: string;
}

export const Crest = memo(function Crest({ id, name, colors: [first, second], size, label }: CrestProps) {
  const clip = useId();
  const plan = CHOSEN[id];
  const shield = SHIELDS[plan?.shield ?? pick(id, 'shield', SHIELD_IDS)];
  const field = FIELDS[plan?.field ?? pick(id, 'field', FIELD_IDS)];
  const sign = plan?.sign ?? pick(id, 'sign', SIGN_IDS);
  const small = size < 28;
  const [x, y, h] = field.at;
  const under = field.on === 'second' ? second : first;
  const ink = legible(under, [field.on === 'second' ? first : second], inkOn(under), 3.8);
  // Dark clubs get a light edge; the others keep their own.
  const edge = legible(SURFACE, [second, first], '#aeb5c4', 3);
  const letters = monogram(name);
  const scale = h / 14;
  const wide = letters.length > 1 ? 0.78 : 1;
  return (
    <svg width={size} height={size} viewBox="3 1 42 46" style={FIXED} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <clipPath id={clip}><path d={shield} /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <path d="M0 0h48v48H0Z" fill={first} />
        {field.d && <path d={field.d} fill={second} />}
        {/* One soft light from the left, the same on faces and patches. */}
        {!small && <path d="M24 0h24v48H24Z" fill="#000" opacity=".12" />}
      </g>
      {!small && (
        <>
          {field.on === 'plate' && (
            <path d="M14 11.500h20a1.5 1.5 0 0 1 1.5 1.500v10.500c0 5.5-4.5 9-11.5 12-7-3-11.5-6.5-11.5-12V13a1.5 1.5 0 0 1 1.5-1.500Z" fill={first} stroke={ink} strokeWidth="1.5" />
          )}
          {sign === 'letters' ? (
            <g fill="none" stroke={ink} strokeWidth={2.5 / scale / (letters.length > 1 ? wide : 1)} strokeLinecap="round" strokeLinejoin="round"
              transform={`translate(${x} ${y}) scale(${scale * wide}) translate(${letters.length > 1 ? -12 : -5} -7)`}>
              {[...letters].map((l, i) => <path key={i} d={LETTERS[l] ?? ''} transform={`translate(${i * 14} 0)`} />)}
            </g>
          ) : (
            <path d={SIGNS[sign]} fill={ink} fillRule="evenodd" transform={`translate(${x} ${y}) scale(${(h * (field.on === 'first' ? 1.25 : 1.5)) / 24}) translate(-12 -12)`} />
          )}
        </>
      )}
      <path d={shield} fill="none" stroke={edge} strokeWidth={small ? 3 : 2} strokeLinejoin="round" />
    </svg>
  );
});



import { memo, useId } from 'react';
import { ICONS } from './icons';
import { SURFACE, inkOn, legible, pick } from './color';
import { LETTERS } from './letters';

/** The sign of a group: a round sewn patch, with a thing of the curva on it. Never a cross, a fist or a flame. */
const FIELDS = {
  plain: '',
  half: 'M24 0h24v48H24Z',
  base: 'M0 31h48v17H0Z',
  slash: 'M48 0v48H0Z',
} as const;
const SIGNS = ['letters', 'letters', 'letters', 'megaphone', 'flag', 'banner'] as const;

export interface PatchProps { id: string; name: string; colors: readonly [string, string]; size: number; label?: string }

export const Patch = memo(function Patch({ id, name, colors, size, label }: PatchProps) {
  // Two groups of one curva share the colours: half of them wear them the other way round.
  const [first, second] = pick(id, 'swap', [false, true]) ? [colors[1], colors[0]] : colors;
  const clip = useId();
  const field = FIELDS[pick(id, 'field', Object.keys(FIELDS) as (keyof typeof FIELDS)[])];
  const sign = pick(id, 'sign', SIGNS);
  const small = size < 28;
  const edge = legible(SURFACE, [second, first], '#aeb5c4', 3);
  const ink = legible(first, [second], inkOn(first), 3.8);
  const letter = name.replace(/^(The|I|Gli|Gruppo|Ultras|Vecchia) /, '')[0]?.toUpperCase() ?? '';
  return (
    <svg width={size} height={size} viewBox="1 1 46 46" style={{ flex: 'none' }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <clipPath id={clip}><circle cx="24" cy="24" r="21" /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <path d="M0 0h48v48H0Z" fill={first} />
        {field && <path d={field} fill={second} />}
        {!small && <path d="M24 0h24v48H24Z" fill="#000" opacity=".12" />}
      </g>
      <circle cx="24" cy="24" r="21" fill="none" stroke={edge} strokeWidth={small ? 3 : 2.5} />
      {!small && (
        <>
          <circle cx="24" cy="24" r="17.8" fill="none" stroke={ink} strokeWidth="1.1" strokeDasharray="2.6 2" opacity=".85" />
          <circle cx="24" cy="24" r="13.5" fill={first} />
          <g fill="none" stroke={ink} strokeLinecap="round" strokeLinejoin="round" color={ink}
            {...(sign === 'letters'
              ? { strokeWidth: 2.1, transform: 'translate(24 24) scale(1.1) translate(-5 -7)' }
              : { strokeWidth: 1.9, transform: 'translate(24 24) scale(.86) translate(-12 -12)' })}>
            {sign === 'letters' ? <path d={LETTERS[letter] ?? ''} /> : ICONS[sign]}
          </g>
        </>
      )}
    </svg>
  );
});

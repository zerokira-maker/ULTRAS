import { contrastRatio } from '@/ui/accent';

/** The surface the drawings sit on (--bg-panel). */
export const SURFACE = '#1a1d24';
export const PAPER = '#f2f3f5';
export const INK = '#12151b';

export { contrastRatio as contrast };

/** Stable number from an id (FNV-1a, then a final stir): the drawings never use a random source. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** One of the options, by id and by what is being chosen: each trait on its own. */
export const pick = <T,>(id: string, trait: string, options: readonly T[]): T =>
  options[hash(`${trait}:${id}`) % options.length] as T;

/** 0-1, by id and trait. */
export const share = (id: string, trait: string): number => (hash(`${trait}:${id}`) % 1000) / 1000;

const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** `amount` of b into a. */
export function mix(a: string, b: string, amount: number): string {
  const pb = parts(b);
  return `#${parts(a)
    .map((v, i) => Math.round(v + ((pb[i] as number) - v) * amount).toString(16).padStart(2, '0'))
    .join('')}`;
}

/** The first colour that can be told from the surface, or the fallback. */
export function legible(on: string, options: readonly string[], fallback: string, min = 2.6): string {
  return options.find((c) => contrastRatio(c, on) >= min) ?? fallback;
}

/** Black or white, whichever reads on this colour. */
export const inkOn = (on: string): string => (contrastRatio(PAPER, on) >= contrastRatio(INK, on) ? PAPER : INK);

/** The path of the career in the colours of the club: the tile of now, those behind it and the line that joins them. */
export function treeColors([first, second]: readonly [string, string]): Record<`--${'now' | 'now-ink' | 'done' | 'path' | 'path-ink'}`, string> {
  const path = legible(SURFACE, [second, first], mix(first, '#ffffff', 0.45), 3.4);
  return { '--now': first, '--now-ink': inkOn(first), '--done': mix(SURFACE, first, 0.42), '--path': path, '--path-ink': inkOn(path) };
}

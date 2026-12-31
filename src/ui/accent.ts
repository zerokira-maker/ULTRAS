/** Accent colour derived from the followed club's primary colour (sez. 26): always readable on the dark theme. */

const BG = '#1a1d24'; // --bg-panel, the lightest surface the accent sits on
const TEXT_DARK = '#0d1016';
const TEXT_LIGHT = '#ffffff';
const MIN_CONTRAST = 4.5;

export interface Accent {
  accent: string;
  accentText: string;
}

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1] as string, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(a: string, b: string): number {
  const ca = parseHex(a);
  const cb = parseHex(b);
  if (!ca || !cb) return 1;
  const [hi, lo] = [luminance(ca), luminance(cb)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Lightens dark colours towards white until readable on the panel background. Null if the colour is invalid. */
export function accentFor(hex: string | null | undefined): Accent | null {
  const rgb = hex ? parseHex(hex) : null;
  if (!rgb) return null;
  let color = rgb;
  for (let step = 0; step < 20 && contrastRatio(toHex(color), BG) < MIN_CONTRAST; step += 1) {
    color = color.map((v) => v + (255 - v) * 0.1) as [number, number, number];
  }
  const accent = toHex(color);
  const accentText =
    contrastRatio(accent, TEXT_DARK) >= contrastRatio(accent, TEXT_LIGHT) ? TEXT_DARK : TEXT_LIGHT;
  return { accent, accentText };
}

/** The colours of a club as they are, for stripes and bands (never under a text): also on one part of the page. */
export function clubColorVars(colors: readonly [string, string]): Record<'--club-1' | '--club-2', string> {
  return { '--club-1': colors[0], '--club-2': colors[1] };
}

/** Applies (or clears, with null) the club's stripe colours on the document. */
export function applyClubColors(colors: readonly [string, string] | null, root: HTMLElement = document.documentElement): void {
  for (const [name, value] of Object.entries(clubColorVars(colors ?? ['', '']))) {
    if (value) root.style.setProperty(name, value);
    else root.style.removeProperty(name);
  }
}

/** Applies (or clears, with null) the accent CSS variables on the document. */
export function applyAccent(accent: Accent | null, root: HTMLElement = document.documentElement): void {
  if (accent) {
    root.style.setProperty('--accent', accent.accent);
    root.style.setProperty('--accent-text', accent.accentText);
  } else {
    root.style.removeProperty('--accent');
    root.style.removeProperty('--accent-text');
  }
}

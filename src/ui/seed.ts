/** Seed helpers. UI-side randomness is fine: the chosen seed is then fixed in the World. */
export const MAX_SEED = 4294967295;

export function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
}

/** Returns the seed, or null if the text is not an integer in 0..MAX_SEED. */
export function parseSeed(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,10}$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n <= MAX_SEED ? n : null;
}

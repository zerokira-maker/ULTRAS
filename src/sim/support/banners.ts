/**
 * Banners with a message (sez. 20.3): free text with a topic. The text goes
 * through a filter (list in src/data/content/banner-filter.json) that rejects
 * vulgarity, insults and discriminatory words; what passes still has effects by
 * topic (balance matchday.banners.topics): club relation, respect, reputation,
 * public image, sanction risk, and a chance of being stopped at the gate.
 */
import type { GameData } from '@/data/loader';
import type { FilterCategory } from '@/data/schemas/matchday';
import type { BannerTopicEffects } from '@/data/schemas/matchdayBalance';
import type { BannerTopic } from './types';

export type BannerCheck = { ok: true; text: string } | { ok: false; reason: 'empty' | 'tooLong' | FilterCategory };

/** Look-alike digits and symbols read as the letters they imitate. */
const LOOK_ALIKE: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
};

/** Lowercase, no accents, look-alikes mapped. Letters and separators are kept apart. */
function fold(text: string): string {
  const base = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  let out = '';
  for (const ch of base) out += LOOK_ALIKE[ch] ?? ch;
  return out;
}

const collapse = (s: string): string => s.replace(/([a-z])\1+/g, '$1');

/** Words (collapsed) and the flat letter string of a text, as the filter sees it. */
export function normalizeBannerText(text: string): { words: string[]; flat: string } {
  const words = fold(text)
    .split(/[^a-z]+/)
    .filter((w) => w.length > 0)
    .map(collapse);
  return { words, flat: collapse(fold(text).replace(/[^a-z]/g, '')) };
}

/** Filter + length check. The returned text is trimmed with single spaces. */
export function checkBannerText(data: GameData, raw: string): BannerCheck {
  const text = raw.trim().replace(/\s+/g, ' ');
  if (text.length === 0) return { ok: false, reason: 'empty' };
  if (text.length > data.balance.matchday.plan.bannerMaxLength) return { ok: false, reason: 'tooLong' };
  const { words, flat } = normalizeBannerText(text);
  // Discriminatory first: it is the heaviest reason shown to the player.
  const order: FilterCategory[] = ['discriminatory', 'insult', 'vulgar'];
  for (const category of order) {
    for (const e of data.content.bannerFilter.entries) {
      if (e.category !== category) continue;
      const stem = collapse(e.stem);
      if (e.wholeWord ? words.includes(stem) : flat.includes(stem)) return { ok: false, reason: category };
    }
  }
  return { ok: true, text };
}

export function topicEffects(data: GameData, topic: BannerTopic): BannerTopicEffects {
  return data.balance.matchday.banners.topics[topic];
}

/** Low / medium / high hint of a topic (UI): from its sanction and confiscation risk. */
export function bannerRiskHint(data: GameData, topic: BannerTopic): 'low' | 'medium' | 'high' {
  const e = topicEffects(data, topic);
  const risk = Math.max(e.sanctionRisk, e.confiscationRisk);
  const cfg = data.balance.matchday.banners;
  return risk >= cfg.hintHigh ? 'high' : risk >= cfg.hintMedium ? 'medium' : 'low';
}

/**
 * Chance a message banner is stopped at the gate:
 * base * (1 + heat/100 * heatWeight) * (1 - relation/200 * relationWeight) * arrival factor.
 * `heat` 0-100 (group), `relation` -100..100 (club with the group).
 */
export function confiscationChance(
  data: GameData,
  topic: BannerTopic,
  heat: number,
  relation: number,
  arrivalFactor: number,
  heated: boolean,
): number {
  const cfg = data.balance.matchday.banners;
  const base = cfg.topics[topic].confiscationRisk;
  const p =
    base *
    (1 + (heat / 100) * cfg.heatWeight) *
    (1 - (relation / 200) * cfg.relationWeight) *
    arrivalFactor *
    (heated ? 1.3 : 1);
  return Math.min(cfg.maxConfiscation, Math.max(0, p));
}

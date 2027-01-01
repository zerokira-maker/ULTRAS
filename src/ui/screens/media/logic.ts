/** Pure UI logic of the media screen (news, social page, statements). Tested in tests/mediaUi.test.ts. */
import type { GameDate } from '@/core/date';
import type { PostTopic, StatementSubject } from '@/data/schemas/mediaBalance';
import type { MediaView, NewsView } from '@/sim/media/views';
import type { NewsTone } from '@/sim/media/types';

export const MEDIA_TABS = ['news', 'social', 'statements'] as const;
export type MediaTab = (typeof MEDIA_TABS)[number];
export type NewsFilter = 'all' | 'us' | 'twins';

export interface MediaUiState {
  tab: MediaTab;
  filter: NewsFilter;
  /** Last ones chosen; used only while they are open. */
  topic: PostTopic | null;
  subject: StatementSubject | null;
}

export const MEDIA_DEFAULT: MediaUiState = { tab: 'news', filter: 'all', topic: null, subject: null };

/** Only the news about our group have a tone. */
export function filterNews(news: readonly NewsView[], filter: NewsFilter): NewsView[] {
  return news.filter((n) => filter === 'all' || (filter === 'us' ? n.tone !== null : n.twins === true));
}

export type ToneName = 'critical' | 'neutral' | 'favourable';

/** Never the colour alone: a mark and a word (mediaUi.newsTone.<name>). */
export function toneTag(tone: NewsTone): { name: ToneName; mark: string } {
  if (tone < 0) return { name: 'critical', mark: '▼' };
  return tone > 0 ? { name: 'favourable', mark: '▲' } : { name: 'neutral', mark: '=' };
}

/** Way of an effect (mediaUi.effect.<name>): whether that is good is for the player to say. */
export function effectTag(effect: -1 | 0 | 1): { name: 'down' | 'same' | 'up'; mark: string } {
  if (effect < 0) return { name: 'down', mark: '▼' };
  return effect > 0 ? { name: 'up', mark: '▲' } : { name: 'same', mark: '=' };
}

/** What can be blocked with a reason and a day. */
export interface Blockable {
  blockedKey: string | null;
  opensOn: GameDate | null;
}

/** Open ones first, otherwise in the order they came. */
export function openFirst<T extends Blockable>(items: readonly T[]): T[] {
  return [...items.filter((i) => i.blockedKey === null), ...items.filter((i) => i.blockedKey !== null)];
}

/** The chosen one while it is open, else the first open one. Null: nothing to publish today. */
export function pickOpen<T extends Blockable>(items: readonly T[], chosen: (item: T) => boolean): T | null {
  const open = items.filter((i) => i.blockedKey === null);
  return open.find(chosen) ?? open[0] ?? null;
}

/** A pause that stops two or more of them until the same day, said once above them. */
export function commonPause(items: readonly Blockable[]): { key: string; opensOn: GameDate } | null {
  for (const { blockedKey, opensOn } of items) {
    if (blockedKey === null || opensOn === null) continue;
    if (items.filter((i) => i.blockedKey === blockedKey && i.opensOn === opensOn).length > 1)
      return { key: blockedKey, opensOn };
  }
  return null;
}

/** The commonest reason, "nothing to talk about", has a short text here: it is there for most of them. */
const NOTHING_KEYS = ['error.media.topicClosed', 'error.media.noOccasion', 'error.media.noCrisis'];
export const noteKey = (blockedKey: string): string =>
  NOTHING_KEYS.includes(blockedKey) ? 'mediaUi.nothingNow' : blockedKey;

/** What the banner of a crisis offers: the statement, or the reason why not (with its day, if any). */
export function crisisAnswer({ speaks, subjects }: MediaView['statements']): Blockable & { open: boolean } {
  if (!speaks) return { open: false, blockedKey: 'mediaUi.crisis.notYours', opensOn: null };
  const subject = subjects.find((s) => s.subject === 'crisis');
  if (!subject) return { open: false, blockedKey: null, opensOn: null };
  const { blockedKey, opensOn } = subject;
  return { open: blockedKey === null, blockedKey, opensOn };
}

/** "+120", "-35", "0" */
export function signedCount(n: number, language: string): string {
  return new Intl.NumberFormat(language, { signDisplay: 'exceptZero' }).format(Math.round(n));
}

export interface HistoryBar {
  date: GameDate;
  followers: number;
  /** Percent of the highest, from zero: a small change must look small. */
  width: number;
}

/** Newest first. */
export function historyBars(
  history: readonly { date: GameDate; followers: number }[],
  max = 12,
): HistoryBar[] {
  const kept = [...history].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, max);
  const top = Math.max(0, ...kept.map((h) => h.followers));
  return kept.map((h) => ({ ...h, width: top > 0 ? Math.round((h.followers / top) * 100) : 0 }));
}

export const pressTotal = ({ bad, neutral, good }: MediaView['press'][number]) => bad + neutral + good;

export const topicFocusKey = (topic: PostTopic) => `post-topic-${topic}`;
export const subjectFocusKey = (subject: StatementSubject) => `statement-subject-${subject}`;

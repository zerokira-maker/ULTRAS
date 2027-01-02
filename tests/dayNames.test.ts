/**
 * Matches fall on any day of the week, so a text must not assume one. A text may
 * name a day only when it is true whenever the text can show up; those keys are
 * listed here, with the reason.
 */
import { describe, expect, it } from 'vitest';
import itTexts from '@/i18n/it.json';
import enTexts from '@/i18n/en.json';

const DAY_NAMES = {
  it: /(?<!\p{L})(domenic(a|he)|(luned|marted|mercoled|gioved|venerd)[iì]|sabat[oi]|weekend|fine settimana)(?!\p{L})/iu,
  en: /(?<!\p{L})((sun|mon|tues|wednes|thurs|fri|satur)days?|weekends?)(?!\p{L})/iu,
};

/** Key prefixes allowed to name a day. */
const ALLOWED: Record<string, string[]> = {
  'songs, idioms and labels': [
    'chant.every-sunday',
    'chant.for-those-who-are-gone',
    'chant.since-the-first-day',
    'event.sunday-fan-rumour.title',
    'homeExt.slot.weekend',
    'role.trip-organizer.description',
  ],
  'habits and weekends in general': [
    'event.bn-own-forgotten.outcome.mate.body',
    'event.bn-own-job.outcome.take.body',
    'event.bn-store-keys.outcome.evenings',
    'event.boss-talk-absences',
    'event.fa-mentor-offer',
    'event.gr-hub-keys',
    'event.hn-shared-chat.outcome.defend.body',
    'event.msg-banner-storage.body',
    'event.msg-dues-reminder.body',
    'event.msg-work-deadline.body',
    'event.msg-young-turnout.body',
    'event.ou-relegated.outcome.call.body',
    'event.partner-meets-curva.body',
    'event.partner-sunday.body.v1',
    'event.sl-builder.outcome.turnsOk.body',
    'event.sl-canteen.body.v1',
    'event.st-halves-names',
    'event.st-halves-over',
    'event.st-halves-table',
    'event.st-halves-word',
    'event.st-halves-work',
    'event.vo-rules-motion.outcome.yes.body',
    'event.yr-one-more-year.body.v2',
    'event.yr-only-one.outcome.saturdays.body',
    'goal.good-worker.reached.v2',
    'goal.time-for-two',
    'guide.word.newGame.shift-worker',
    'guide.word.newGame.worker',
    'news.daspo-wave.body',
    'news.stadium-works.title',
    'news.transport-strike',
    'work.hours',
  ],
  'an appointment that is not a match': [
    'event.dp-late-payers',
    'event.fa-old-guard-dinner.body',
    'event.gr-leaked-meeting.body',
    'event.ld-park',
    'event.msg-group-photo.body',
    'event.msg-newsletter-club.body',
    'event.msg-old-member-funeral.body',
    'event.msg-summer-closure.body',
    'event.msg-supervisor-note.body',
    'event.saturday-shift.outcome.refuse.body',
  ],
  'fits the weekday the event is limited to': [
    'event.id-friend-other-side',
    'event.msg-assembly-minutes.body',
    'event.msg-away-signup.body.v1',
    'event.msg-board-circular.body',
    'event.msg-group-assembly.body',
    'inbox.career.absence.when.weekend',
  ],
};
const prefixes = Object.values(ALLOWED).flat();
const covers = (prefix: string, key: string) => key === prefix || key.startsWith(`${prefix}.`);

/** [key, text] of every string that names a day. */
function naming(node: unknown, pattern: RegExp, path = ''): [string, string][] {
  if (typeof node === 'string') return pattern.test(node) ? [[path, node]] : [];
  return Object.entries(node as object).flatMap(([k, v]) => naming(v, pattern, path ? `${path}.${k}` : k));
}

const found = { it: naming(itTexts, DAY_NAMES.it), en: naming(enTexts, DAY_NAMES.en) };

describe('days of the week in texts', () => {
  it.each(['it', 'en'] as const)('%s: names a day only where it cannot be wrong', (lang) => {
    const bad = found[lang].filter(([key]) => !prefixes.some((p) => covers(p, key)));
    expect(bad.map(([key, text]) => `${key}: ${text}`)).toEqual([]);
  });

  it('lists no key that has stopped naming a day', () => {
    const keys = [...found.it, ...found.en].map(([key]) => key);
    expect(prefixes.filter((p) => !keys.some((k) => covers(p, k)))).toEqual([]);
  });
});

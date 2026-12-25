import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import itTexts from '@/i18n/it.json';
import enTexts from '@/i18n/en.json';
import { buildTextCatalog, hasTextKey } from '@/data/textCatalog';
import {
  NEWS_SCOPES,
  OUTLET_KINDS,
  POST_TONES,
  POST_TOPICS,
  STATEMENT_STANCES,
  STATEMENT_SUBJECTS,
  type PostTopic,
} from '@/data/schemas/mediaBalance';
import type { NewsView, StatementSubjectView } from '@/sim/media/views';
import {
  MEDIA_TABS,
  commonPause,
  crisisAnswer,
  effectTag,
  filterNews,
  historyBars,
  noteKey,
  openFirst,
  pickOpen,
  pressTotal,
  signedCount,
  toneTag,
} from '@/ui/screens/media/logic';
import { uiStore } from '@/ui/uiStore';

const pause = 'error.media.postPause';
const topic = (id: PostTopic, blockedKey: string | null = null, opensOn: string | null = null) => ({
  topic: id,
  blockedKey,
  opensOn,
});

describe('news', () => {
  const news = [-1, null, 0, 1].map((tone, i) => ({ id: `n${i}`, tone }) as NewsView);

  it('about us: only what has a tone, neutral included, in the same order', () => {
    expect(filterNews(news, 'all')).toEqual(news);
    expect(filterNews(news, 'us').map((n) => n.id)).toEqual(['n0', 'n2', 'n3']);
  });

  it('tells the tones and the effects apart without the colour', () => {
    const tags = ([-1, 0, 1] as const).map(toneTag);
    expect(tags.map((x) => x.name)).toEqual(['critical', 'neutral', 'favourable']);
    expect(new Set(tags.map((x) => x.mark)).size).toBe(3);
    const effects = ([-1, 0, 1] as const).map(effectTag);
    expect(effects.map((x) => x.name)).toEqual(['down', 'same', 'up']);
    expect(new Set(effects.map((x) => x.mark)).size).toBe(3);
  });

  it('counts what an outlet has said of us', () => {
    expect(pressTotal({ bad: 2, neutral: 0, good: 3 } as never)).toBe(5);
  });
});

describe('what can be published', () => {
  const items = [
    topic('nextHome', pause, '2027-01-10'),
    topic('community'),
    topic('win', pause),
    topic('club'),
  ];

  it('puts the open ones first and keeps the order', () => {
    expect(openFirst(items).map((x) => x.topic)).toEqual(['community', 'club', 'nextHome', 'win']);
    expect(items[0]!.topic).toBe('nextHome');
  });

  it('keeps the chosen one only while it is open', () => {
    const chosen = (id: PostTopic) => pickOpen(items, (x) => x.topic === id)?.topic;
    expect(chosen('club')).toBe('club');
    expect(chosen('nextHome')).toBe('community');
    expect(pickOpen([items[0]!, items[2]!], () => true)).toBeNull();
    expect(pickOpen([], () => true)).toBeNull();
  });

  it('says once a pause common to two or more, even with others closed for another reason', () => {
    const day = '2027-01-10';
    const paused = [topic('win', pause, day), topic('club', pause, day)];
    const closed = topic('rivals', 'error.media.topicClosed');
    expect(commonPause(paused)).toEqual({ key: pause, opensOn: day });
    expect(commonPause([closed, ...paused, topic('community')])).toEqual({ key: pause, opensOn: day });
    // One only, or on different days: each says its own.
    expect(commonPause([paused[0]!, closed])).toBeNull();
    expect(commonPause([paused[0]!, topic('club', pause, '2027-01-11')])).toBeNull();
    expect(commonPause([closed, closed])).toBeNull();
    expect(commonPause([])).toBeNull();
  });

  it('says in short that there is nothing to talk about, and the other reasons in full', () => {
    expect(noteKey('error.media.topicClosed')).toBe('mediaUi.nothingNow');
    expect(noteKey('error.media.noOccasion')).toBe('mediaUi.nothingNow');
    expect(noteKey('error.media.answered')).toBe('error.media.answered');
  });
});

describe('crisis', () => {
  const subject = (blockedKey: string | null) =>
    ({ subject: 'crisis', blockedKey, opensOn: null, about: null, options: [] }) as StatementSubjectView;
  const answer = (speaks: boolean, subjects: StatementSubjectView[]) =>
    crisisAnswer({ speaks, subjects, worth: 'high', list: [] });

  it('leads to the statement, or says why it does not', () => {
    const closed = { open: false, opensOn: null };
    expect(answer(true, [subject(null)])).toEqual({ open: true, blockedKey: null, opensOn: null });
    const answered = 'error.media.answered';
    expect(answer(true, [subject(answered)])).toEqual({ ...closed, blockedKey: answered });
    const paused = { ...subject('error.media.statementPause'), opensOn: '2027-01-10' };
    expect(answer(true, [paused])).toMatchObject({ open: false, opensOn: '2027-01-10' });
    expect(answer(true, [])).toEqual({ ...closed, blockedKey: null });
    expect(answer(false, [subject(null)])).toEqual({ ...closed, blockedKey: 'mediaUi.crisis.notYours' });
  });
});

describe('followers', () => {
  it('writes a change with its sign', () => {
    expect([120, -35, 0, 0.4].map((n) => signedCount(n, 'it'))).toEqual(['+120', '-35', '0', '0']);
    expect(signedCount(12345, 'it')).toBe('+12.345');
  });

  it('draws the last twelve month ends from zero, newest first', () => {
    const month = (i: number) => `2027-${String(i).padStart(2, '0')}-28`;
    const history = Array.from({ length: 12 }, (_, i) => ({ date: month(i + 1), followers: (i + 1) * 100 }));
    const bars = historyBars([{ date: '2026-12-31', followers: 9999 }, ...history]);
    expect(bars).toHaveLength(12);
    expect(bars[0]).toEqual({ date: month(12), followers: 1200, width: 100 });
    // The one left out does not set the scale.
    expect(bars[11]!.width).toBe(8);
    expect(historyBars([{ date: month(1), followers: 0 }])[0]!.width).toBe(0);
    expect(historyBars([])).toEqual([]);
  });
});

describe('state of the screen', () => {
  it('is kept while other screens are visited', () => {
    const before = uiStore.getState();
    const media = { ...before.media, tab: 'social' as const, topic: 'club' as const };
    uiStore.setState({ media, screen: 'news' });
    uiStore.getState().setScreen('group');
    uiStore.getState().cycleScreen(1);
    uiStore.getState().setScreen('news');
    expect(uiStore.getState().media).toEqual(media);
    uiStore.setState(before);
  });
});

describe('texts of the screen', () => {
  const catalogs = { it: buildTextCatalog(itTexts), en: buildTextCatalog(enTexts) };
  const missing = (keys: string[]) =>
    keys.flatMap((k) =>
      Object.entries(catalogs)
        .filter(([, catalog]) => !hasTextKey(catalog, k))
        .map(([language]) => `${language}: ${k}`),
    );

  it('every fixed key used by the components exists', () => {
    const dir = 'src/ui/screens/media';
    const source = [...readdirSync(dir).map((f) => `${dir}/${f}`), 'src/ui/screens/NewsScreen.tsx']
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n');
    const keys = [...source.matchAll(/'((?:mediaUi|newsScreen|nav|inbox|groupUi|error)\.[\w.]+)'/g)].map(
      (m) => m[1]!,
    );
    expect(keys.length).toBeGreaterThan(30);
    expect(missing(keys)).toEqual([]);
  });

  it('every key built from a value exists', () => {
    const moods = ['low', 'medium', 'high'];
    const each = (prefix: string, values: readonly string[]) => values.map((v) => `${prefix}.${v}`);
    expect(
      missing([
        ...each('mediaUi.tab', MEDIA_TABS),
        ...each('mediaUi.topic', POST_TOPICS),
        ...each('mediaUi.tone', POST_TONES),
        ...each('mediaUi.result', ['good', 'viral', 'crisis']),
        ...each('mediaUi.subject', STATEMENT_SUBJECTS),
        ...each('mediaUi.stance', STATEMENT_STANCES),
        ...each('mediaUi.outletKind', OUTLET_KINDS),
        ...each('newsScreen.scope', NEWS_SCOPES),
        ...each('mediaUi.newsTone', ['critical', 'neutral', 'favourable']),
        ...each('mediaUi.press.stance', ['friendly', 'balanced', 'severe']),
        ...each('mediaUi.image.policeIs', ['better', 'same', 'worse']),
        ...each('mediaUi.image.clubIs', ['better', 'same', 'worse']),
        ...each('mediaUi.effectOn', ['image', 'respect', 'club', 'heat']),
        ...each('mediaUi.effect', ['up', 'same', 'down']),
        ...each('mediaUi.social.reach', moods),
        ...each('mediaUi.statements.worth', ['low', 'medium']),
        ...each('risk', moods),
      ]),
    ).toEqual([]);
  });
});

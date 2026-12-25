/** The desk: outlet and tone of the news, public image elsewhere (M7, block 6). */
import { describe, expect, it } from 'vitest';
import itTexts from '@/i18n/it.json';
import { GameEngine } from '@/core/engine';
import type { NewsTone } from '@/sim/media/types';
import { ROLE } from '@/data/schemas/content';
import { clubGroup } from '@/sim/club/who';
import { leanOf, outletFor, pressScore, toneFor } from '@/sim/media/desk';
import { pushNews } from '@/sim/media/news';
import { getNewsFeed } from '@/sim/media/views';
import { severityFactor } from '@/sim/law/heat';
import { runRecruitment } from '@/sim/group/recruitment';
import { clubTarget, driftStanding } from '@/sim/group/standing';
import { expectedFollowers, imageShift, nudge } from '@/sim/media/state';
import { prescriptionChance } from '@/sim/trips/prescriptions';
import { as, mediaData, setup } from './mediaHelpers';
import { answerPending, realData } from './helpers';

const real = realData();
const plain = mediaData();
const { outlets, pins, topics } = real.world.outlets;
const ids = (n: number) => Array.from({ length: n }, (_, i) => `news-${i}`);

type Tree = { [k: string]: string | Tree };
function flatten(tree: Tree, prefix = ''): [string, string][] {
  return Object.entries(tree).flatMap(([k, v]) =>
    typeof v === 'string' ? [[`${prefix}${k}`, v] as [string, string]] : flatten(v, `${prefix}${k}.`),
  );
}
const texts = flatten(itTexts as unknown as Tree);

describe('outlets.json and the texts', () => {
  it('every pin is a body that exists and every topic begins a text', () => {
    const keys = new Set(texts.map(([k]) => k));
    for (const key of Object.keys(pins)) expect(keys.has(key), key).toBe(true);
    for (const { prefix } of topics) expect(texts.some(([k]) => k.startsWith(prefix)), prefix).toBe(true);
  });

  it('a body that names an outlet is pinned to it', () => {
    // "Tele Provincia" and "la Voce dello Stadio" alike: without the article.
    const plainName = (s: string) => s.toLowerCase().replace(/^(il|la|l'|lo) ?/, '');
    const wrong = texts
      .filter(([k]) => /^news\..*\.body(\.|$)/.test(k))
      .flatMap(([key, text]) => {
        const named = outlets.filter((o) => text.toLowerCase().includes(plainName(o.name)));
        return named.length > 0 && !named.some((o) => o.id === pins[key]) ? [`${key}: ${named.map((o) => o.name).join()}`] : [];
      });
    expect(wrong).toEqual([]);
  });
});

describe('which outlet', () => {
  it('is drawn among those of the scope, all of them, the same every time', () => {
    for (const scope of ['local', 'national'] as const) {
      const draw = () => ids(400).map((id) => outletFor(real, 5, { id, bodyKey: 'x', scope }).id);
      const got = draw();
      expect(new Set(got)).toEqual(new Set(outlets.filter((o) => o.scope === scope).map((o) => o.id)));
      expect(draw()).toEqual(got);
    }
  });

  it('is the one the text names, whatever the scope', () => {
    for (const [bodyKey, outletId] of Object.entries(pins))
      for (const scope of ['local', 'national'] as const)
        expect(outletFor(real, 5, { id: 'news-1', bodyKey, scope }).id).toBe(outletId);
  });
});

describe('tone', () => {
  const tones = (image: number, key: string, stance = 0, intensity = 0): (NewsTone | null)[] => {
    const ctx = setup(plain);
    const { group } = as(ctx, 'card-holder');
    group.stats.publicImage = image;
    group.ideology.intensity = intensity;
    const outlet = { ...outlets[0]!, stance };
    return ids(200).map((id) => toneFor(ctx.world, plain, group, { id, key }, outlet));
  };
  const mean = (list: (NewsTone | null)[]) => list.reduce<number>((s, t) => s + (t ?? 0), 0) / list.length;

  it('news that are not about us have none, nor has anything without a group', () => {
    const ctx = setup(plain);
    expect(leanOf(real, 'news.weather-rain')).toBeNull();
    const item = { id: 'news-1', key: 'news.clash.win' };
    expect(toneFor(ctx.world, plain, null, item, outlets[0]!)).toBeNull();
    expect(tones(50, 'news.weather-rain').every((t) => t === null)).toBe(true);
  });

  it('starts from what the text says and moves by one step at most', () => {
    const seen = (key: string) => new Set([0, 100].flatMap((image) => [-1, 1].flatMap((s) => tones(image, key, s))));
    expect(leanOf(real, 'news.media.crisis')).toBe(-1);
    expect(leanOf(real, 'news.media.crisis-over')).toBe(0);
    expect(seen('news.media.crisis')).toEqual(new Set([-1, 0]));
    expect(seen('news.media.viral')).toEqual(new Set([0, 1]));
    expect(seen('news.media.crisis-over')).toEqual(new Set([-1, 0, 1]));
  });

  it('a better image, a friendlier outlet and less politics make it better', () => {
    const key = 'news.media.crisis-over';
    expect(mean(tones(80, key))).toBeGreaterThan(mean(tones(5, key)));
    expect(mean(tones(30, key, 0.8))).toBeGreaterThan(mean(tones(30, key, -0.8)));
    expect(mean(tones(45, key, 0, 0))).toBeGreaterThan(mean(tones(45, key, 0, 100)));
  });

  it('who speaks for the group counts', () => {
    const ctx = setup(plain);
    const { p, group } = as(ctx, 'communications-head');
    const score = (communication: number) => {
      p.attributes.communication = communication;
      return pressScore(ctx.world, plain, group, outlets[0]!, 0.5);
    };
    expect(score(20) - score(10)).toBeCloseTo(plain.balance.media.tone.skill, 10);
  });

  it('words count less near the ends: no number of them takes the image to 0 or 100', () => {
    expect([0, 25, 50, 75, 100].map((image) => imageShift(image, -2))).toEqual([-0, -1, -2, -3, -4]);
    expect([0, 25, 50, 75, 100].map((image) => imageShift(image, 2))).toEqual([4, 3, 2, 1, 0]);
    for (const delta of [-3, 3]) {
      const { group } = as(setup(plain), 'card-holder');
      for (let i = 0; i < 100; i++) nudge(group, { publicImage: delta });
      expect(group.stats.publicImage).toBeGreaterThan(0);
      expect(group.stats.publicImage).toBeLessThan(100);
    }
  });

  it('moves the public image of our group, by scope, and only with a tone', () => {
    const { effect } = plain.balance.media.tone;
    for (const scope of ['local', 'national'] as const) {
      const ctx = setup(plain);
      const { group } = as(ctx, 'card-holder');
      for (let i = 0; i < 30; i++) {
        const before = group.stats.publicImage;
        const item = pushNews(ctx, { key: 'news.clash.draw', scope });
        expect(outlets.some((o) => o.id === item.outletId)).toBe(true);
        expect(group.stats.publicImage).toBeCloseTo(before + imageShift(before, item.tone! * effect[scope]), 8);
      }
      const before = group.stats.publicImage;
      expect(pushNews(ctx, { key: 'news.weather-rain' }).tone).toBeNull();
      expect(group.stats.publicImage).toBe(before);
    }
  });
});

describe('the feed', () => {
  it('is newest first, with name and kind of the outlet', () => {
    const ctx = setup(plain);
    for (let i = 0; i < 5; i++) pushNews(ctx, { key: 'news.clash.draw' });
    const feed = getNewsFeed(ctx.world, plain, 3);
    expect(feed.map((n) => n.id)).toEqual(ctx.world.news.slice(-3).reverse().map((n) => n.id));
    const last = ctx.world.news.at(-1)!;
    const outlet = outlets.find((o) => o.id === last.outletId)!;
    expect(feed[0]).toMatchObject({ outlet: outlet.name, outletKind: outlet.kind, tone: last.tone });
  });

  it('in a whole game every news item has an outlet of the file and a tone within bounds', () => {
    const engine = GameEngine.newGame(3, real);
    for (let i = 0; i < 120; i++) {
      while (answerPending(engine)) void 0;
      engine.advanceOneDay();
    }
    expect(engine.world.news.length).toBeGreaterThan(5);
    for (const n of engine.world.news) {
      expect(outlets.map((o) => o.id)).toContain(n.outletId);
      expect([-1, 0, 1, null]).toContain(n.tone);
      expect(n.tone === null).toBe(leanOf(real, n.titleKey) === null);
    }
  }, 60_000);
});

describe('what the public image is worth elsewhere', () => {
  const { neutralImage } = real.balance.media;

  it('police and questura are harder on a group with a bad image', () => {
    const ctx = setup(plain);
    const group = clubGroup(ctx.world)!;
    const at = (image: number) => {
      group.stats.publicImage = image;
      return severityFactor(ctx.world, plain, group);
    };
    expect(at(neutralImage)).toBeCloseTo(severityFactor(ctx.world, plain), 10);
    expect(at(neutralImage - 25) / at(neutralImage)).toBeCloseTo(1 + 0.5 * plain.balance.law.image.effect, 10);
    expect(at(100)).toBeGreaterThan(0);
    const banned = (image: number) => {
      group.stats.publicImage = image;
      return prescriptionChance(ctx.world, plain, group, 'romula', 'residentsBan');
    };
    expect(banned(0)).toBeGreaterThan(banned(60));
  });

  it('the club warms to a group people like, within the scale', () => {
    const wild = mediaData((d) => {
      d.balance.group.drift.clubRelation.perImage = 50;
      d.balance.group.drift.clubRelation.rate = 1;
    });
    for (const data of [plain, wild])
      for (const image of [0, 100]) {
        const ctx = setup(data);
        const group = clubGroup(ctx.world)!;
        const { relationWithGroups } = ctx.world.clubs[group.clubId]!;
        relationWithGroups[group.id] = 0;
        for (let i = 0; i < 12; i++) {
          group.stats.publicImage = image;
          driftStanding(ctx.world, data, group);
        }
        const now = relationWithGroups[group.id]!;
        expect(Math.sign(now)).toBe(image > neutralImage ? 1 : -1);
        expect(Math.abs(now)).toBeLessThanOrEqual(100);
        expect(Math.abs(clubTarget(data, group))).toBeLessThanOrEqual(100);
      }
  });

  it('a page more followed than expected brings candidates in July', () => {
    const candidates = (share: number | null) => {
      const ctx = setup(mediaData((d) => void (d.balance.media.followers.recruits = 20)));
      const { group } = as(ctx, ROLE.groupLeader);
      if (share === null) delete ctx.world.media.social[group.id];
      else ctx.world.media.social[group.id]!.followers = Math.round(expectedFollowers(ctx.data, group) * share);
      return runRecruitment(ctx, group).candidates;
    };
    expect(candidates(1.5)).toBe(candidates(1) + 10);
    expect(candidates(null)).toBe(candidates(1));
  });
});

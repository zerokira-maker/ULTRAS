/** Texts of M7 that could say something untrue: what they must not promise any more, in both languages. */
import { describe, expect, it } from 'vitest';
import { eventNeeds } from '@/sim/events/engine';
import it_ from '@/i18n/it.json';
import en from '@/i18n/en.json';
import { realData } from './helpers';

type Tree = { [k: string]: string | Tree };

/** Every text under a key, in both languages. */
function texts(key: string): string {
  const read = (tree: Tree | string | undefined): string[] =>
    typeof tree === 'string' ? [tree] : Object.values(tree ?? {}).flatMap(read);
  return [it_, en]
    .flatMap((lang) => {
      const found = read(key.split('.').reduce<Tree | string | undefined>((t, k) => (typeof t === 'object' ? t[k] : undefined), lang as Tree));
      expect(found.length, key).toBeGreaterThan(0);
      return found;
    })
    .join('\n');
}

describe('texts of M7', () => {
  it.each([
    // It can go after a season or for the results, with no protest on.
    ['society.episode.coachGone', /contestazione|protest/],
    ['society.episode.presidentGone', /contestazione|protest/],
    // "1 voti", "1 votes".
    ['clubMsg.campaign.voteYes', /\} (voti|votes)/],
    ['clubMsg.campaign.voteNo', /\} (voti|votes)/],
    // A match of the other kind can come before it.
    ['social.post.nextHome.sober', /prossima|next/],
    ['social.post.nextAway.sober', /prossima|next/],
    // Made in the last weeks, it lasts until the end of the next season.
    ['news.clubLife.agreement', /fino a fine|until the end/],
    // With closures that add up a home match can still be left.
    ['clubMsg.closure.noMatch', /non si gioca più|calendario finito|no home matches left|fixtures over/],
    // He may already have a DASPO.
    ['lawMsg.memberFined', /Niente divieti|stadio resta aperto|No bans|stadium stays open/],
    // Only the group of the protagonist can stay out.
    ['event.curva-common-vote-support.body', /Chi vota contro|Whoever votes/],
  ])('%s', (key, untrue) => {
    expect(texts(key)).not.toMatch(untrue);
  });

  it('the length of the agreements is told whole', () => {
    expect(texts('clubUi.requests.intro')).toMatch(/fine della prossima[^]*end of the next/);
  });

  it('a collection does not name the leader: he can be the one accused, or the protagonist', () => {
    const data = realData();
    expect(eventNeeds(data, data.events.find((e) => e.id === 'law-collection')!)).not.toContain('leader');
  });
});

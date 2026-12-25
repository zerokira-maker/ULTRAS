import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import itTexts from '@/i18n/it.json';
import enTexts from '@/i18n/en.json';
import { buildTextCatalog, hasTextKey } from '@/data/textCatalog';
import { CAMPAIGN_TARGETS, REQUEST_KINDS } from '@/data/schemas/clubBalance';
import { CLUB_EPISODES } from '@/sim/club/types';
import type { ClosureView, GroupStandingView, RequestView } from '@/sim/club/views';
import {
  closureAccess,
  episodeText,
  relationBand,
  requestsBlock,
  speakReason,
  splitStandings,
} from '@/ui/screens/society/logic';
import { SCREENS } from '@/ui/uiStore';

const request = (over: Partial<RequestView> = {}): RequestView => ({
  kind: 'tickets',
  state: null,
  date: null,
  blockedKey: null,
  chance: 'medium',
  ...over,
});
const closure = (over: Partial<ClosureView> = {}): ClosureView => ({
  match: { id: 'm', date: '2027-01-12', opponent: { id: 'c', name: 'C' } as never },
  left: 1,
  choice: null,
  yours: true,
  ...over,
});

describe('relation with the club', () => {
  it('has five bands, symmetric around zero', () => {
    const at = (values: number[]) => values.map(relationBand);
    expect(at([-100, -60])).toEqual(['hostile', 'hostile']);
    expect(at([-59, -20])).toEqual(['tense', 'tense']);
    expect(at([-19, 0, 19])).toEqual(['neutral', 'neutral', 'neutral']);
    expect(at([20, 59])).toEqual(['good', 'good']);
    expect(at([60, 100])).toEqual(['excellent', 'excellent']);
  });

  it('keeps our group apart from the others', () => {
    const group = (groupId: string, own: boolean): GroupStandingView => ({
      groupId,
      own,
      name: groupId,
      relation: 0,
    });
    const [ours, a, b] = [group('ours', true), group('a', false), group('b', false)];
    expect(splitStandings([ours, a, b])).toEqual({ own: ours, others: [a, b] });
    expect(splitStandings([a])).toEqual({ own: null, others: [a] });
    expect(splitStandings([])).toEqual({ own: null, others: [] });
  });
});

describe('requests', () => {
  const role = 'error.club.role';

  it('says once why he cannot speak, also when every kind is agreed', () => {
    const talk = { blockedKey: 'error.club.notMember', chance: 'low' as const };
    expect(speakReason({ speaks: false, requests: [], talk })).toBe('error.club.notMember');
    const quiet = { ...talk, blockedKey: null };
    expect(speakReason({ speaks: false, requests: [request({ blockedKey: role })], talk: quiet })).toBe(role);
    expect(speakReason({ speaks: false, requests: [request({ state: 'active' })], talk: quiet })).toBe(role);
    expect(speakReason({ speaks: true, requests: [], talk })).toBeNull();
  });

  it('says once a reason common to the kinds still to ask', () => {
    const waiting = 'error.club.waiting';
    const pending = request({ kind: 'storage', state: 'waiting', date: '2027-01-10' });
    const blocked = [request({ blockedKey: waiting }), request({ kind: 'banners', blockedKey: waiting })];
    expect(requestsBlock([pending, ...blocked])).toBe(waiting);
    expect(requestsBlock([pending, blocked[0]!, request({ blockedKey: 'error.club.rest' })])).toBeNull();
    expect(requestsBlock([pending, blocked[0]!])).toBeNull();
    expect(requestsBlock([request(), request()])).toBeNull();
  });
});

describe('closed sector', () => {
  it('lets the leader choose until the day before the match', () => {
    expect(closureAccess(closure(), true, '2027-01-11')).toEqual({ buttons: true, reason: null });
    expect(closureAccess(closure({ choice: 'home' }), true, '2027-01-11').buttons).toBe(true);
    const late = { buttons: false, reason: 'error.club.closureLate' };
    expect(closureAccess(closure({ yours: false }), true, '2027-01-12')).toEqual(late);
  });

  it('has no buttons for the others, or without a match', () => {
    const others = { buttons: false, reason: 'error.club.leaderOnly' };
    expect(closureAccess(closure({ yours: false }), false, '2027-01-01')).toEqual(others);
    expect(closureAccess(closure({ yours: false }), false, '2027-01-12')).toEqual(others);
    const unscheduled = closureAccess(closure({ match: null }), true, '2027-01-01');
    expect(unscheduled).toEqual({ buttons: false, reason: null });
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

  it('names the request and the person of an episode', () => {
    expect(episodeText({ date: '2027-01-01', kind: 'agreed', request: 'storage' })).toEqual({
      key: 'society.episode.agreed',
      params: { name: '' },
      request: 'society.request.storage.name',
    });
    expect(episodeText({ date: '2027-01-01', kind: 'newSlo', name: 'A B' })).toEqual({
      key: 'society.episode.newSlo',
      params: { name: 'A B' },
      request: null,
    });
    expect(missing(CLUB_EPISODES.map((kind) => episodeText({ date: '', kind }).key))).toEqual([]);
  });

  it('every fixed key used by the components exists', () => {
    const dir = 'src/ui/screens/society';
    const source = [...readdirSync(dir).map((f) => `${dir}/${f}`), 'src/ui/screens/SocietyScreen.tsx']
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n');
    const keys = [...source.matchAll(/'((?:clubUi|society|error|club)\.[\w.]+)'/g)].map((m) => m[1]!);
    expect(keys.length).toBeGreaterThan(30);
    expect(missing(keys)).toEqual([]);
  });

  it('every key built from a value exists', () => {
    const moods = ['low', 'medium', 'high'];
    const each = (values: readonly string[], ...keys: ((v: string) => string)[]) =>
      values.flatMap((v) => keys.map((k) => k(v)));
    expect(
      missing([
        ...each(SCREENS, (s) => `nav.${s}`),
        ...each(['hostile', 'tense', 'neutral', 'good', 'excellent'], (b) => `clubUi.relation.band.${b}`),
        ...each(
          moods,
          (m) => `clubUi.people.opennessLevel.${m}`,
          (m) => `clubUi.relation.permitsLevel.${m}`,
          (m) => `clubUi.relation.gateLevel.${m}`,
          (m) => `clubUi.requests.chances.${m}`,
          (m) => `clubUi.campaign.needs.${m}`,
        ),
        ...each(
          REQUEST_KINDS,
          (k) => `society.request.${k}.name`,
          (k) => `society.request.${k}.hint`,
        ),
        ...each(['active', 'waiting'], (s) => `clubUi.requests.${s}`),
        ...each(
          CAMPAIGN_TARGETS,
          (c) => `society.target.${c}`,
          (c) => `clubUi.campaign.on.${c}`,
          (c) => `clubUi.campaign.start.${c}.name`,
          (c) => `clubUi.campaign.start.${c}.hint`,
        ),
        ...each(
          ['coach', 'president', 'picket', 'endFree', 'endStale'],
          (c) => `clubUi.campaign.confirm.${c}`,
        ),
        ...each(['picket', 'end'], (c) => `clubUi.campaign.${c}.name`),
        ...each(['free', 'stale'], (c) => `clubUi.campaign.end.${c}`),
        ...each(
          ['outside', 'home'],
          ...['name', 'hint', 'decided'].map((k) => (c: string) => `clubUi.closure.${c}.${k}`),
        ),
        'matchday.locked.sectorClosed',
        'matchday.panel.closed',
      ]),
    ).toEqual([]);
  });
});

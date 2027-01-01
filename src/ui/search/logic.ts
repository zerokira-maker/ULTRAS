/** Pure logic of the search bar. Tested in tests/search.test.ts. */
import type { SearchIndexView } from '@/sim/searchIndex';
import type { Screen } from '../uiStore';

/** In the order they are listed. */
export const SEARCH_KINDS = ['club', 'group', 'footballer', 'member', 'screen'] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export type SearchTarget =
  | { kind: 'club'; clubId: string }
  | { kind: 'group'; id: string; clubId: string; ours: boolean }
  | { kind: 'footballer'; id: string; clubId: string }
  | { kind: 'member'; id: string; groupId: string }
  | { kind: 'screen'; screen: Screen };

export interface SearchEntry {
  key: string;
  name: string;
  /** What tells it from the others with a similar name. */
  detail: string;
  /** Name as it is compared. */
  folded: string;
  target: SearchTarget;
}

export const MAX_PER_KIND = 5;

/** Lower case, no accents, one space between the words, apostrophes as spaces. */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’'`\s]+/g, ' ')
    .trim();
}

const entry = (name: string, detail: string, key: string, target: SearchTarget): SearchEntry => ({
  key,
  name,
  detail,
  folded: foldText(name),
  target,
});

export function buildEntries(index: SearchIndexView, screens: readonly { screen: Screen; name: string }[]): SearchEntry[] {
  const clubName = new Map(index.clubs.map((c) => [c.id, c.name]));
  const of = (clubId: string): string => clubName.get(clubId) ?? '';
  return [
    ...index.clubs.map((c) => entry(c.name, c.city, `club-${c.id}`, { kind: 'club', clubId: c.id })),
    ...index.groups.map((g) => entry(g.name, of(g.clubId), `group-${g.id}`, { kind: 'group', id: g.id, clubId: g.clubId, ours: g.ours })),
    ...index.footballers.map((f) => entry(f.name, of(f.clubId), `footballer-${f.id}`, { kind: 'footballer', id: f.id, clubId: f.clubId })),
    ...index.members.map((m) => entry(m.name, m.group, `member-${m.id}`, { kind: 'member', id: m.id, groupId: m.groupId })),
    ...screens.map((s) => entry(s.name, '', `screen-${s.screen}`, { kind: 'screen', screen: s.screen })),
  ];
}

/** 0: the name starts so; 1: one of its words does; 2: it is somewhere inside; -1: no. */
function rank(folded: string, query: string): number {
  const at = folded.indexOf(query);
  if (at <= 0) return at;
  return folded.includes(` ${query}`) ? 1 : 2;
}

export interface SearchGroup {
  kind: SearchKind;
  entries: SearchEntry[];
}

/** Groups with something in them, the best names first, at most `max` each. */
export function search(entries: readonly SearchEntry[], text: string, max = MAX_PER_KIND): SearchGroup[] {
  const query = foldText(text);
  if (query === '') return [];
  const found = new Map<SearchKind, { e: SearchEntry; r: number }[]>();
  for (const e of entries) {
    const r = rank(e.folded, query);
    if (r < 0) continue;
    const list = found.get(e.target.kind);
    if (list) list.push({ e, r });
    else found.set(e.target.kind, [{ e, r }]);
  }
  return SEARCH_KINDS.flatMap((kind) => {
    const list = found.get(kind);
    if (!list) return [];
    list.sort((a, b) => a.r - b.r || (a.e.folded === b.e.folded ? (a.e.key < b.e.key ? -1 : 1) : a.e.folded < b.e.folded ? -1 : 1));
    return [{ kind, entries: list.slice(0, max).map(({ e }) => e) }];
  });
}

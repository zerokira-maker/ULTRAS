/**
 * Schema of a story of «Imprese»: src/data/ventures/<id>.json. All the stories run on the same engine (sim/ventures) and
 * hold no numbers of balance (balance/ventures.json). Days are counted on the nominal length of the story, from 1: the
 * engine stretches them when the story is tied to a match.
 *
 * Texts: src/i18n/ventures/<id>.{it,en}.json, read as venture.<id>.<key>; the keys are listed by ventureTextKeys().
 * Only zod is imported here: prove.local/check-venture.mjs reads this file from Node.
 */
import { z } from 'zod';

export const VENTURE_IDS = ['not-him', 'old-band', 'their-banner', 'bulldozers', 'their-ground'] as const;
export type VentureId = (typeof VENTURE_IDS)[number];
export const VENTURE_MODES = ['calm', 'hard', 'offer', 'stealth'] as const;
export type VentureMode = (typeof VENTURE_MODES)[number];
export const VENTURE_RISKS = ['low', 'medium', 'high'] as const;
export type VentureRisk = (typeof VENTURE_RISKS)[number];
/** clue: points at a truth. ally: a person on his side. favour: owed to him. secret: a hold on somebody. means: a thing. */
export const CARD_KINDS = ['clue', 'ally', 'favour', 'secret', 'means'] as const;
export type CardKind = (typeof CARD_KINDS)[number];
/** Best first. triumph and costly are won. */
export const VENTURE_OUTCOMES = ['triumph', 'costly', 'saved', 'rout'] as const;
export type VentureOutcome = (typeof VENTURE_OUTCOMES)[number];
/** What a move of the finale is for. push: nearer to the goal. shield: the threat goes down. time: minutes back. */
export const FINALE_AIMS = ['push', 'shield', 'time'] as const;
export type FinaleAim = (typeof FINALE_AIMS)[number];
export const REPLY_HITS = ['time', 'threat', 'card'] as const;
export type ReplyHit = (typeof REPLY_HITS)[number];

/** Kebab case, no dot and no underscore: it is part of an i18n key. */
const id = z.string().regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/);
const ids = z.array(id);
const day = z.number().int().min(1);

const placeSchema = z.strictObject({
  id,
  /** Name of an icon of ui/art/icons.tsx. */
  icon: z.string(),
  /** On the map, 0-100: keep 8-92, and at least 20 of distance between two places (one below the other: 18 in y). */
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
});

const personSchema = z.strictObject({
  id,
  /** Proper name, the same in both languages. */
  name: z.string().min(3),
  gender: z.enum(['m', 'f']),
  age: z.number().int().min(14).max(90),
  /** Where he is found. */
  place: id,
  /** Known from the first day; the others appear with `meets`. */
  known: z.boolean(),
  /** foe: the adversary (exactly one). */
  foe: z.literal(true).optional(),
  /** His face wears the colours of the other club. */
  rival: z.literal(true).optional(),
});

const cardSchema = z.strictObject({
  id,
  kind: z.enum(CARD_KINDS),
  /** The truths it speaks for (the notebook shows it). Every truth in which it can be had must be there. Absent: it says nothing. */
  points: ids.min(1).optional(),
  /** Whom it is about: it is written under that person. */
  about: id.optional(),
});

const resultSchema = z.strictObject({
  /** In which truths; absent: in all those the other results do not name. */
  truths: ids.min(1).optional(),
  gives: ids.default([]),
  meets: ids.default([]),
  /** Only with a counter: percent of its goal. */
  count: z.number().int().min(1).max(40).optional(),
});

const moveSchema = z.strictObject({
  id,
  place: id,
  /** With whom; absent: the place itself. */
  person: id.optional(),
  mode: z.enum(VENTURE_MODES),
  risk: z.enum(VENTURE_RISKS),
  evenings: z.union([z.literal(1), z.literal(2)]),
  /** Euro out of his own pocket, paid in any case. */
  money: z.number().int().min(5).max(200).optional(),
  /** Cards he must hold, all of them. */
  needs: ids.default([]),
  from: day.optional(),
  until: day.optional(),
  /** One text each: ok1, ok2... */
  results: z.array(resultSchema).min(1).max(3),
});

const planStepSchema = z.strictObject({
  id,
  day,
  /** Moves he has not made yet: gone. Cards: gone even when held (at most two in a story). */
  burns: z.strictObject({ moves: ids.default([]), cards: ids.default([]) }),
});

const finaleMoveSchema = z.strictObject({
  id,
  place: id,
  /** open: always there. card: needs cards, good in every truth. key: one of the ways to win, good only in `truths`. */
  kind: z.enum(['open', 'card', 'key']),
  aim: z.enum(FINALE_AIMS),
  risk: z.enum(VENTURE_RISKS),
  minutes: z.number().int().min(5).max(30),
  needs: ids.default([]),
  truths: ids.min(1).optional(),
});

export const ventureSchema = z.strictObject({
  id: z.enum(VENTURE_IDS),
  order: z.number().int().min(1).max(5),
  days: z.number().int().min(20).max(120),
  /** match: the day of the finale is that of a match. derby: at home with the fiercest rival; away: in their city. */
  match: z.enum(['derby', 'away']).optional(),
  /** Another fanbase is in the story, {rival}. Implied by match. stranger: neither enemy nor friend. */
  rival: z.enum(['stranger']).optional(),
  unlock: z.strictObject({ level: z.number().int().min(0).max(5), days: z.number().int().min(0) }),
  /** Something to gather: men, signatures, people. crowd: a share of the real group (balance). */
  counter: z.strictObject({ goal: z.union([z.number().int().min(2), z.literal('crowd')]) }).optional(),
  truths: z.array(z.strictObject({ id })).length(3),
  places: z.array(placeSchema).min(1).max(8),
  people: z.array(personSchema).min(1).max(7),
  cards: z.array(cardSchema).min(1),
  moves: z.array(moveSchema).min(1).max(35),
  plan: z.array(planStepSchema).min(1),
  twist: z.strictObject({ day, gives: ids.default([]) }),
  /** Before the finale: one of the two. */
  sacrifice: z.array(z.strictObject({ id, gives: ids.default([]), loses: ids.default([]) })).length(2),
  /** What older stories leave. card: he starts with it. alarm: the adversary is on his guard. */
  legacy: z
    .array(z.strictObject({ id, venture: z.enum(VENTURE_IDS), outcomes: z.array(z.enum(VENTURE_OUTCOMES)).min(1), card: id.optional(), alarm: z.literal(true).optional() }))
    .default([]),
  finale: z.strictObject({
    /** On the clock when it starts. */
    minutes: z.number().int().min(60).max(240),
    moves: z.array(finaleMoveSchema).min(3).max(14),
    replies: z.array(z.strictObject({ id, hits: z.enum(REPLY_HITS) })).min(3).max(8),
  }),
});

export type VentureDef = z.infer<typeof ventureSchema>;
export type VentureMoveDef = VentureDef['moves'][number];
export type FinaleMoveDef = VentureDef['finale']['moves'][number];
export type VentureCardDef = VentureDef['cards'][number];

/** The result of a move in a truth: the one that names it, else the one that names none. -1: none (the checks forbid it). */
export function resultIndex(m: VentureMoveDef, truth: string): number {
  const own = m.results.findIndex((r) => r.truths?.includes(truth));
  return own >= 0 ? own : m.results.findIndex((r) => !r.truths);
}

/** The ways to win in a truth. */
export const keysOf = (v: VentureDef, truth: string): FinaleMoveDef[] => v.finale.moves.filter((m) => m.kind === 'key' && m.truths?.includes(truth));

/** Cards that can be had in a truth: moves (needs, people, `from` and `until` ignored), twist, sacrifice. Legacy does not count. */
export function reachableCards(v: VentureDef, truth: string): Set<string> {
  const have = new Set<string>([...v.twist.gives, ...v.sacrifice.flatMap((s) => s.gives)]);
  const met = new Set(v.people.filter((p) => p.known).map((p) => p.id));
  for (let before = -1; before !== have.size + met.size; ) {
    before = have.size + met.size;
    for (const m of v.moves) {
      if (m.person && !met.has(m.person)) continue;
      if (!m.needs.every((c) => have.has(c))) continue;
      const r = m.results[resultIndex(m, truth)];
      r?.gives.forEach((c) => have.add(c));
      r?.meets.forEach((p) => met.add(p));
    }
  }
  return have;
}

/** Everything zod cannot see. Empty: the story is sound. */
export function ventureIssues(v: VentureDef): string[] {
  const out: string[] = [];
  const truths = v.truths.map((t) => t.id);
  const sets = {
    place: new Set(v.places.map((p) => p.id)),
    person: new Set(v.people.map((p) => p.id)),
    card: new Set(v.cards.map((c) => c.id)),
    move: new Set(v.moves.map((m) => m.id)),
    truth: new Set(truths),
  };
  const known = (what: keyof typeof sets, list: readonly string[], where: string) => {
    for (const x of list) if (!sets[what].has(x)) out.push(`${where}: unknown ${what} ${x}`);
  };
  const unique = (list: readonly string[], what: string) => {
    if (new Set(list).size !== list.length) out.push(`${what}: duplicate id`);
  };
  unique(truths, 'truths');
  unique(v.places.map((p) => p.id), 'places');
  unique(v.people.map((p) => p.id), 'people');
  unique(v.cards.map((c) => c.id), 'cards');
  unique(v.moves.map((m) => m.id), 'moves');
  unique(v.plan.map((p) => p.id), 'plan');
  unique(v.finale.moves.map((m) => m.id), 'finale.moves');
  unique(v.finale.replies.map((r) => r.id), 'finale.replies');
  for (const p of v.people) known('place', [p.place], `people.${p.id}`);
  if (v.people.filter((p) => p.foe).length !== 1) out.push('people: exactly one foe');
  for (const c of v.cards) {
    known('truth', c.points ?? [], `cards.${c.id}`);
    known('person', c.about ? [c.about] : [], `cards.${c.id}`);
  }
  for (const m of v.moves) {
    const at = `moves.${m.id}`;
    known('place', [m.place], at);
    known('person', m.person ? [m.person] : [], at);
    known('card', m.needs, at);
    for (const r of m.results) {
      known('truth', r.truths ?? [], at);
      known('card', r.gives, at);
      known('person', r.meets, at);
      if (r.count && !v.counter) out.push(`${at}: count without a counter`);
    }
    for (const t of truths) {
      const r = m.results[resultIndex(m, t)];
      if (!r) out.push(`${at}: no result in ${t}`);
      for (const c of r?.gives ?? []) {
        const points = v.cards.find((x) => x.id === c)?.points;
        if (points && !points.includes(t)) out.push(`${at}: in ${t} it gives ${c}, which does not point there`);
      }
    }
  }
  for (const p of v.plan) {
    known('move', p.burns.moves, `plan.${p.id}`);
    known('card', p.burns.cards, `plan.${p.id}`);
    if (p.day >= v.days) out.push(`plan.${p.id}: after the end`);
  }
  if (v.plan.reduce((n, p) => n + p.burns.cards.length, 0) > 2) out.push('plan: burns more than two cards');
  if (v.twist.day < v.days * 0.4 || v.twist.day > v.days * 0.65) out.push('twist: not half way');
  known('card', v.twist.gives, 'twist');
  for (const s of v.sacrifice) known('card', [...s.gives, ...s.loses], `sacrifice.${s.id}`);
  for (const l of v.legacy) known('card', l.card ? [l.card] : [], `legacy.${l.id}`);
  for (const m of v.finale.moves) {
    const at = `finale.moves.${m.id}`;
    known('place', [m.place], at);
    known('card', m.needs, at);
    known('truth', m.truths ?? [], at);
    if ((m.kind === 'key') !== (m.truths !== undefined)) out.push(`${at}: truths are of the keys, and only of them`);
    if (m.kind === 'open' ? m.needs.length > 0 : m.needs.length === 0) out.push(`${at}: open needs nothing, the others need cards`);
    if (m.kind === 'key' && (m.needs.length < 2 || m.needs.length > 3)) out.push(`${at}: a key needs 2 or 3 cards`);
    if (m.kind === 'key' && m.aim !== 'push') out.push(`${at}: a key pushes`);
  }
  for (const t of truths) {
    const have = reachableCards(v, t);
    const keys = keysOf(v, t);
    if (keys.length < 3) out.push(`truth ${t}: ${keys.length} ways to win, at least 3`);
    for (const k of keys) for (const c of k.needs) if (!have.has(c)) out.push(`truth ${t}: ${k.id} needs ${c}, which cannot be had`);
  }
  return out;
}

/** Every text a story needs, without venture.<id>. in front. */
export function ventureTextKeys(v: VentureDef): string[] {
  const of = (list: readonly { id: string }[], path: string, ...ends: string[]) => list.flatMap((x) => (ends.length ? ends.map((e) => `${path}.${x.id}.${e}`) : [`${path}.${x.id}`]));
  return [
    'title', 'tagline', 'offer', 'deadline',
    ...(v.counter ? ['counter'] : []),
    ...of(v.truths, 'truths', 'theory', 'reveal'),
    ...of(v.places, 'places', 'name', 'about'),
    ...of(v.people, 'people', 'role', 'about'),
    ...of(v.cards, 'cards', 'name', 'text'),
    ...v.moves.flatMap((m) => [`moves.${m.id}.title`, ...m.results.map((_, i) => `moves.${m.id}.ok${i + 1}`), `moves.${m.id}.ko`]),
    ...of(v.plan, 'plan'),
    ...of(v.truths, 'twist'),
    ...of(v.legacy, 'legacy'),
    'sacrifice.text', ...of(v.sacrifice, 'sacrifice', 'title', 'text'),
    'finale.title', 'finale.text', 'finale.goal', 'finale.threat',
    ...v.finale.moves.flatMap((m) => ['title', 'ok', 'ko', ...(m.kind === 'key' ? ['wrong'] : [])].map((e) => `finale.moves.${m.id}.${e}`)),
    ...of(v.finale.replies, 'finale.replies'),
    ...VENTURE_OUTCOMES.map((o) => `outcomes.${o}`),
  ];
}

/** Names a text may use in braces. rival, rivalCity: only with `match` or `rival`; goal: only with a counter. */
export const VENTURE_PARAMS = ['me', 'club', 'group', 'city', 'rival', 'rivalCity', 'rivalGroup', 'goal'] as const;

/**
 * Salts of the pure lot() draws (sim/football/math.ts: lot(...parts) -> [0, 1) from a hash).
 * Lots never consume the RNG stream, so two systems drawing with the same parts would get
 * the same number: every salt lives here, one namespace per module, and tests/lots.test.ts
 * checks they are unique. Older salts keep their historic value (changing one reshuffles
 * saved games' outcomes); new ones use '<module>.<key>'.
 *
 * Usage: lot(world.seed, matchIdOrDate, lotKey('trips', 'draw'), ...parts).
 * Roller salts end with '-' and get an id appended (law/chance.ts lotRoller).
 */
export const LOT_SALTS = {
  support: { carried: 'carried' },
  trips: { draw: 'trip', prescription: 'prescription', searchRoller: 'trip-' },
  law: {
    search: 'search',
    searchPlace: 'search-place',
    searchRoller: 'search-',
    convocation: 'convocation',
    questore: 'questore',
    charged: 'law.charged',
    hqCharge: 'law.hq-charge',
    courtDay: 'law.court-day',
    dismissal: 'law.dismissal',
    guilt: 'law.guilt',
    conviction: 'law.conviction',
    informer: 'law.informer',
    informerWho: 'law.informer-who',
    check: 'law.check',
    checkWrong: 'law.check-wrong',
    checkWho: 'law.check-who',
    clues: 'law.clues',
    boardVote: 'law.board-vote',
    truthDay: 'law.truth-day',
    confess: 'law.confess',
    homeSearch: 'law.home-search',
    homeRoller: 'law.home-roller-',
  },
  clashes: { participants: 'clashes.participants', contingent: 'clashes.contingent', ambush: 'clashes.ambush', allies: 'clashes.allies' },
  rivals: {
    episode: 'rivals.episode',
    turnCount: 'rivals.turn-count',
    turnMonth: 'rivals.turn-month',
    turnStep: 'rivals.turn-step',
    turnPair: 'rivals.turn-pair',
    motionMonth: 'rivals.motion-month',
    motionChance: 'rivals.motion-chance',
    motionVote: 'rivals.motion-vote',
    answerDay: 'rivals.answer-day',
    answer: 'rivals.answer',
  },
  curva: {
    phase: 'curva.phase',
    phaseLength: 'curva.phase-length',
    aggregate: 'curva.aggregate',
    birth: 'curva.birth',
    ending: 'curva.ending',
    commonVote: 'curva.common-vote',
    npcCount: 'curva.npc-count',
    npcMonth: 'curva.npc-month',
    npcKind: 'curva.npc-kind',
    mediation: 'curva.mediation',
  },
  club: {
    slo: 'club.slo',
    sloLeaves: 'club.slo-leaves',
    answerDay: 'club.answer-day',
    answer: 'club.answer',
    talk: 'club.talk',
    breach: 'club.breach',
    coach: 'club.coach',
    president: 'club.president',
    newPresident: 'club.new-president',
    turnover: 'club.turnover',
    drop: 'club.drop',
    closureKind: 'club.closure-kind',
    npcRequest: 'club.npc-request',
    npcCampaign: 'club.npc-campaign',
    npcTarget: 'club.npc-target',
    npcClosure: 'club.npc-closure',
    campaignVote: 'club.campaign-vote',
    groupLean: 'club.group-lean',
    groupDrift: 'club.group-drift',
    incident: 'club.incident',
  },
  media: {
    outlet: 'media.outlet',
    tone: 'media.tone',
    followers: 'media.followers',
    postText: 'media.post-text',
    crisis: 'media.crisis',
    viral: 'media.viral',
    crisisEnd: 'media.crisis-end',
    npcPost: 'media.npc-post',
    npcStatement: 'media.npc-statement',
    npcDelay: 'media.npc-delay',
    npcStance: 'media.npc-stance',
  },
  partner: { person: 'partner.person' },
  weather: { rain: 'weather.rain', temp: 'weather.temp', wind: 'weather.wind', forecast: 'weather.forecast' },
  hq: { review: 'hq.review', proposal: 'hq.proposal' },
  stall: { sale: 'stall.sale', collection: 'stall.collection', plan: 'stall.plan', party: 'stall.party' },
  accounts: {
    theft: 'cashbox.theft',
    amount: 'cashbox.amount',
    check: 'cashbox.check',
    board: 'cashbox.board',
    quit: 'cashbox.quit',
    leak: 'cashbox.leak',
  },
  purse: { offer: 'purse.offer', pay: 'purse.pay' },
  politics: {
    climate: 'government.climate',
    fact: 'government.fact',
    factMatch: 'government.fact-match',
    factKind: 'government.fact-kind',
    decide: 'government.decide',
    kind: 'government.kind',
    region: 'government.region',
    weeks: 'government.weeks',
  },
  economy: { choreography: 'economy.choreography', choreographyPick: 'economy.choreography-pick' },
  goals: { dice: 'goals.dice', draw: 'goals.draw' },
} as const;

export type LotModule = keyof typeof LOT_SALTS;

export function lotKey<M extends LotModule>(module: M, key: keyof (typeof LOT_SALTS)[M]): string {
  return (LOT_SALTS[module] as Record<PropertyKey, string>)[key] as string;
}

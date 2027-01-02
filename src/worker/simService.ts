/**
 * Simulation service: everything the UI can ask the worker. Pure logic over
 * GameEngine + SaveStore, so it runs in Node tests (fake-indexeddb) as well as
 * in the worker (sim.worker.ts only exposes it through Comlink).
 *
 * Errors are thrown as SimServiceError whose message is an i18n key
 * (Comlink forwards it to the UI as a rejected promise).
 *
 * Extending: add query methods returning small view models for new screens
 * (e.g. getStandings(), getMember(id)); never return the full World.
 */
import { getSearchIndex, type SearchIndexView } from '@/sim/searchIndex';
import { getBanners, getRestart, type BannersView, type RestartView } from '@/sim/banners/views';
import { GameEngine, type ContinueResult } from '@/core/engine';
import type { CommandResult } from '@/core/commands';
import type { Snapshot } from '@/core/snapshot';
import type { GameData } from '@/data/loader';
import type { SaveSlotMeta } from '@/save/db';
import { exportSaveFile, importSaveFile } from '@/save/exportImport';
import { createSaveFile } from '@/save/saveFile';
import type { SaveStore } from '@/save/saveStore';
import type { NewGameSetup, World } from '@/core/world';
import { PRESENTATION } from '@/data/presentation';
import { hasClub } from '@/sim/football/defs';
import { getMatchStage, type MatchStageView } from '@/sim/football/stageView';
import { validateProtagonistSetup } from '@/sim/career/setup';
import * as career from '@/sim/career/views';
import type {
  CareerOptionsView,
  GroupView,
  MatchPlanView,
  WorkWeekView,
  MemberView,
  ProtagonistView,
  TasksView,
} from '@/sim/career/views';
import * as groupViews from '@/sim/group/views';
import { getCurvaLife, type CurvaLifeView } from '@/sim/curva/views';
import { getVentures, type VenturesView } from '@/sim/ventures/views';
import { getMovement, type MovementView } from '@/sim/movement/views';
import { getClubAffairs, type ClubAffairsView } from '@/sim/club/views';
import { getPurse, type PurseView } from '@/sim/economy/purseViews';
import { getEconomy, type EconomyView } from '@/sim/economy/views';
import { getFanbases, type FanbasesView } from '@/sim/rivals/views';
import type {
  CurvaView,
  GroupDetailView,
  FormerMembersView,
  MemberProfileView,
  MembersTableView,
  OrgChartView,
} from '@/sim/group/views';
import { getClashStory, type ClashStoryView } from '@/sim/clashes/story';
import { getDecision } from '@/sim/events/views';
import type { DecisionView } from '@/sim/events/views';
import { getMedia, getNewsFeed, type MediaView, type NewsView } from '@/sim/media/views';
import { getGoals, type GoalsView } from '@/sim/goals/views';
import { getMotion, type MotionView } from '@/sim/career/motionView';
import * as football from '@/sim/football/queries';
import * as liveViews from '@/sim/football/liveViews';
import type { MatchCentreView } from '@/sim/football/liveViews';
import * as chronicleViews from '@/sim/football/chronicleView';
import * as supportViews from '@/sim/support/views';
import type { CurvaPanelView, MatchdayPlanView } from '@/sim/support/views';
import * as tripViews from '@/sim/trips/views';
import type { TripsView } from '@/sim/trips/views';
import { getJusticeView, type JusticeView } from '@/sim/law/views';
import { getInventoryView, type InventoryView } from '@/sim/group/inventoryViews';
import type { MatchChronicleView } from '@/sim/football/chronicleView';
import type {
  ClubDetailView,
  ClubListItem,
  CompetitionIndexView,
  CupView,
  HonoursView,
  MatchView,
  PastSeasonView,
  PlayoffView,
  RoundView,
  StandingsView,
} from '@/sim/football/views';

export class SimServiceError extends Error {
  constructor(errorKey: string) {
    super(errorKey);
    this.name = 'SimServiceError';
  }
}

/** Re-throws errors carrying an `errorKey` (save/data errors) as SimServiceError(errorKey). */
async function withErrorKey<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const key = (err as { errorKey?: unknown }).errorKey;
    if (typeof key === 'string') throw new SimServiceError(key);
    throw err;
  }
}

export interface DispatchResult {
  result: CommandResult;
  snapshot: Snapshot;
}

/**
 * Engine ContinueResult plus the outcome of the worker-side autosave.
 * The engine has already advanced when the autosave runs, so an autosave
 * failure never rejects continue(): the UI still gets the new snapshot.
 */
export interface WorkerContinueResult extends ContinueResult {
  /** True if autosaveDue was set and the autosave write failed. */
  autosaveFailed: boolean;
}

/** All methods are async so the Comlink remote and the direct service share this type. */
export interface SimWorkerApi {
  /** `setup.followedClubId` from listClubs(); rejects with error.football.unknownClub. */
  newGame(seed: number, setup?: NewGameSetup): Promise<Snapshot>;
  continue(): Promise<WorkerContinueResult>;
  /** `command` is validated with zod inside the engine (Command type in core/commands.ts). */
  dispatch(command: unknown): Promise<DispatchResult>;
  getSnapshot(): Promise<Snapshot | null>;
  /** Writes the current game in the autosave slot, now. */
  autosave(): Promise<SaveSlotMeta>;
  listSaves(): Promise<SaveSlotMeta[]>;
  /** Saves the current game. Without slotId a new slot is created. */
  save(slotId?: string, name?: string): Promise<SaveSlotMeta>;
  load(slotId: string): Promise<Snapshot>;
  deleteSave(slotId: string): Promise<void>;
  /** Gzip-compressed JSON of the current game, ready to download. */
  exportSave(): Promise<Uint8Array>;
  /** Accepts gzip or plain JSON; replaces the current game. */
  importSave(bytes: Uint8Array): Promise<Snapshot>;

  /* Football queries (M1). View model types: src/sim/football/views.ts. */
  /** Works without a game (new game club choice: start-of-game leagues). */
  listClubs(): Promise<ClubListItem[]>;
  getCompetitions(): Promise<CompetitionIndexView>;
  /** tableId: league id (single table) or pool id. */
  getStandings(tableId: string): Promise<StandingsView>;
  /** Default round: latest dated today or earlier. */
  getRound(tableId: string, round?: number): Promise<RoundView>;
  /** Default club: the followed club. */
  getClubFixtures(clubId?: string): Promise<MatchView[]>;
  getCup(): Promise<CupView>;
  getPlayoff(leagueId: string): Promise<PlayoffView | null>;
  getHonours(): Promise<HonoursView>;
  getPastSeason(season: number): Promise<PastSeasonView>;
  getClub(clubId: string): Promise<ClubDetailView>;

  /*
   * Protagonist, career, group, events (M2). View models: src/sim/career/views.ts,
   * src/sim/events/views.ts. Actions are commands via dispatch():
   *   resolveDecision, buySeasonTicket, setStandPosition, planMatch, visitHub,
   *   applyForRole, withdrawApplication, chooseTaskApproach, declineTask
   * (schemas in src/sim/career/commands.ts and src/sim/events/commands.ts).
   */
  getProtagonist(): Promise<ProtagonistView>;
  /** Roles (blockers, chance) and level 0 actions (season ticket, hub, stand position). */
  getCareerOptions(): Promise<CareerOptionsView>;
  /** Next followed-club matches with attend plan, cost and work/study availability. */
  getMatchPlans(limit?: number): Promise<MatchPlanView[]>;
  /** His working week, by default the present one, with the matches that fall in it. */
  getWorkWeek(date?: string): Promise<WorkWeekView>;
  getTasks(): Promise<TasksView>;
  /** First step, goals followed and proposed, goals of the group. Commands: acceptGoal, dropGoal, chooseGroupGoals, voteGroupGoals. */
  getGoals(): Promise<GoalsView>;
  /** Vote of no confidence: who is with him; null below the board and for who leads the group. Command: callMotion. */
  getMotion(): Promise<MotionView | null>;
  /** Choices of a decision message (inbox kind 'decision'); null if not a decision. */
  getDecision(messageId: string): Promise<DecisionView | null>;
  /** How a clash went, phase by phase; null where there is nothing to tell. */
  getClashStory(clashId: string): Promise<ClashStoryView | null>;
  /** Default: the protagonist's (affiliated) group. */
  getGroup(groupId?: string): Promise<GroupView>;
  getMember(memberId: string): Promise<MemberView>;
  /** Newest first, with outlet and tone. twinsOnly: about the fanbases twinned with ours. */
  getNews(limit?: number, twinsOnly?: boolean): Promise<NewsView[]>;

  /*
   * Group, members, curva (M3). View models: src/sim/group/views.ts. Actions via dispatch():
   *   proposeAppointment, assignRole, removeRole, discipline, setGroupLine (sim/group/commands.ts),
   *   answerRoleProposal, answerSplitOffer (sim/career/commands.ts).
   */
  getGroupDetail(groupId?: string): Promise<GroupDetailView>;
  getMembersTable(groupId?: string): Promise<MembersTableView>;
  getMemberProfile(memberId: string): Promise<MemberProfileView>;
  getFormerMembers(groupId?: string): Promise<FormerMembersView>;
  getOrgChart(groupId?: string): Promise<OrgChartView>;
  /** Default: the followed club's curva. */
  getCurva(clubId?: string): Promise<CurvaView>;
  /** Followed curva: trends, common decisions, mediation, story (sim/curva/views.ts). */
  getCurvaLife(): Promise<CurvaLifeView>;
  /** National campaign against modern football: the one under way, what could be started. */
  getMovement(): Promise<MovementView>;
  /** «Imprese»: the story under way and those done. Commands: sim/ventures/commands.ts. */
  getVentures(): Promise<VenturesView>;
  /** SLO, requests, campaign, sanctions, closed sector of the followed club («Società»: sim/club/views.ts). */
  getClubAffairs(): Promise<ClubAffairsView>;
  /** Books of our group: months, seasons, forecast, legal fund («Economia»: sim/economy/views.ts). */
  getEconomy(): Promise<EconomyView>;
  /** The protagonist's own money: register, what he can give to his group, odd jobs. */
  getPurse(): Promise<PurseView>;
  /** Page, statements and press of our group («Media»: sim/media/views.ts). */
  getMedia(): Promise<MediaView>;
  /** After the end of his group: who he can join, who would follow him; null otherwise. Commands: joinAfterEnd, foundAfterEnd. */
  getRestart(): Promise<RestartView | null>;
  /** Stolen pezze: taken by our group, who decides, every theft («Pezze»). Command: burnBanner. */
  getBanners(): Promise<BannersView>;
  /** Names for the search bar, with the team or the group they belong to. */
  getSearchIndex(): Promise<SearchIndexView>;
  /** Relations between every fanbase, their history and the latest changes («Tifoserie»). */
  getFanbases(): Promise<FanbasesView>;

  /*
   * Match centre (M4a). View model: src/sim/football/liveViews.ts. Actions via dispatch():
   *   startLiveMatch, advanceLiveMatch, finishLiveMatch (sim/football/live.ts).
   * "Gioca" loop: dispatch advanceLiveMatch, then getMatchCentre(undefined, lastSeq) for the new events.
   */
  /** Default match: the live one, else today's followed-club match. Null = not started / no report. */
  getMatchCentre(matchId?: string, sinceSeq?: number): Promise<MatchCentreView | null>;
  /**
   * Centre + chronicle lines (text, pacing) of a match; lines of events with seq > sinceSeq.
   * Default match as getMatchCentre. Lines are deterministic, rebuilt from the full event list.
   */
  getMatchChronicle(matchId?: string, sinceSeq?: number): Promise<MatchChronicleView | null>;
  /** Line-ups, crowd, chants and choreography of a match, for the 2D pitch (sim/football/stageView.ts). Read-only. */
  getMatchStage(matchId?: string): Promise<MatchStageView | null>;
  /** Stored followed-club reports, newest first. */
  listMatchReports(): Promise<ReturnType<typeof liveViews.listMatchReports>>;

  /*
   * Matchday (M4b). View models: src/sim/support/views.ts. Actions via dispatch():
   *   updateMatchdayPlan, curvaAction (sim/support/commands.ts).
   */
  /** Plan of a followed-club match (default: the next one) with options, limits and IT preview. */
  getMatchdayPlan(matchId?: string): Promise<MatchdayPlanView>;
  /** Panel of the match being played live (available: false otherwise). */
  getCurvaPanel(): Promise<CurvaPanelView>;

  /*
   * Trips, justice, inventory (M5). View models: sim/trips/views.ts, sim/law/views.ts,
   * sim/group/inventoryViews.ts. Actions via dispatch(): setTripPlan, moveItems, discardItems,
   * setCarried (the match plan screen).
   */
  getTrips(): Promise<TripsView>;
  getJustice(): Promise<JusticeView>;
  getInventory(): Promise<InventoryView>;
}

export interface SimServiceDeps {
  /** Validated game data provider (throws DataValidationError on bad data). */
  loadData: () => GameData;
  store: SaveStore;
  /** New slot id generator (outside the simulation, so randomness is fine). */
  newSlotId?: () => string;
}

export function createSimService(deps: SimServiceDeps): SimWorkerApi {
  let engine: GameEngine | null = null;
  const newSlotId = deps.newSlotId ?? (() => `slot-${crypto.randomUUID()}`);

  const requireEngine = (): GameEngine => {
    if (!engine) throw new SimServiceError('error.noGame');
    return engine;
  };

  /** Runs a read-only query on the current world; errors with errorKey become SimServiceError. */
  const query = <T>(fn: (world: World, data: GameData) => T): T => {
    const current = requireEngine();
    try {
      return fn(current.world as World, current.data);
    } catch (err) {
      const key = (err as { errorKey?: unknown }).errorKey;
      if (typeof key === 'string') throw new SimServiceError(key);
      throw err;
    }
  };

  return {
    async newGame(seed, setup = {}) {
      const data = deps.loadData();
      if (setup.followedClubId !== undefined && !hasClub(data, setup.followedClubId)) {
        throw new SimServiceError('error.football.unknownClub');
      }
      const setupError = validateProtagonistSetup(data, setup.protagonist, setup.followedClubId);
      if (setupError) throw new SimServiceError(setupError);
      engine = GameEngine.newGame(seed, data, {}, setup);
      return engine.getSnapshot();
    },

    async continue() {
      const current = requireEngine();
      const result = current.continue();
      let autosaveFailed = false;
      if (result.autosaveDue) {
        try {
          await deps.store.autosave(current.exportWorld());
        } catch {
          autosaveFailed = true;
        }
      }
      return { ...result, autosaveFailed };
    },

    async dispatch(command) {
      const current = requireEngine();
      const result = current.dispatch(command);
      return { result, snapshot: current.getSnapshot() };
    },

    async getSnapshot() {
      return engine ? engine.getSnapshot() : null;
    },

    async autosave() {
      return deps.store.autosave(requireEngine().exportWorld());
    },

    async listSaves() {
      return deps.store.list();
    },

    async save(slotId, name) {
      const world = requireEngine().exportWorld();
      return deps.store.save(slotId ?? newSlotId(), world, name === undefined ? {} : { name });
    },

    async load(slotId) {
      const world = await withErrorKey(() => deps.store.load(slotId));
      engine = GameEngine.fromWorld(world, deps.loadData());
      return engine.getSnapshot();
    },

    async deleteSave(slotId) {
      await deps.store.delete(slotId);
    },

    async exportSave() {
      return exportSaveFile(createSaveFile(requireEngine().exportWorld()));
    },

    async importSave(bytes) {
      const file = await withErrorKey(() => importSaveFile(bytes));
      engine = GameEngine.fromWorld(file.world, deps.loadData());
      return engine.getSnapshot();
    },

    async listClubs() {
      return football.listClubs(engine ? (engine.world as World) : null, deps.loadData());
    },
    async getCompetitions() {
      return query((w, d) => football.getCompetitionIndex(w, d));
    },
    async getStandings(tableId) {
      return query((w, d) => football.getStandings(w, d, tableId));
    },
    async getRound(tableId, round) {
      return query((w, d) => football.getRound(w, d, tableId, round));
    },
    async getClubFixtures(clubId) {
      return query((w, d) => football.getClubFixtures(w, d, clubId));
    },
    async getCup() {
      return query((w, d) => football.getCup(w, d));
    },
    async getPlayoff(leagueId) {
      return query((w, d) => football.getPlayoff(w, d, leagueId));
    },
    async getHonours() {
      return query((w, d) => football.getHonours(w, d));
    },
    async getPastSeason(season) {
      return query((w, d) => football.getPastSeason(w, d, season));
    },
    async getClub(clubId) {
      return query((w, d) => football.getClub(w, d, clubId));
    },

    async getProtagonist() {
      return query((w, d) => career.getProtagonistView(w, d));
    },
    async getCareerOptions() {
      return query((w, d) => career.getCareerOptions(w, d));
    },
    async getMatchPlans(limit) {
      return query((w, d) => career.getMatchPlans(w, d, limit));
    },
    async getWorkWeek(date) {
      return query((w, d) => career.getWorkWeek(w, d, date));
    },
    async getTasks() {
      return query((w, d) => career.getTasksView(w, d));
    },
    async getGoals() {
      return query((w, d) => getGoals(w, d));
    },
    async getMotion() {
      return query((w, d) => getMotion(w, d));
    },
    async getClashStory(clashId) {
      return query((w) => getClashStory(w, clashId));
    },
    async getDecision(messageId) {
      return query((w, d) => getDecision(w, d, messageId));
    },
    async getGroup(groupId) {
      return query((w, d) => career.getGroupView(w, d, groupId));
    },
    async getMember(memberId) {
      return query((w, d) => career.getMemberView(w, d, memberId));
    },
    async getNews(limit, twinsOnly) {
      return query((w, d) => getNewsFeed(w, d, limit, twinsOnly));
    },
    async getGroupDetail(groupId) {
      return query((w, d) => groupViews.getGroupDetail(w, d, groupId));
    },
    async getMembersTable(groupId) {
      return query((w, d) => groupViews.getMembersTable(w, d, groupId));
    },
    async getMemberProfile(memberId) {
      return query((w, d) => groupViews.getMemberProfile(w, d, memberId));
    },
    async getFormerMembers(groupId) {
      return query((w, d) => groupViews.getFormerMembers(w, d, groupId));
    },
    async getOrgChart(groupId) {
      return query((w, d) => groupViews.getOrgChart(w, d, groupId));
    },
    async getCurva(clubId) {
      return query((w) => groupViews.getCurvaView(w, clubId));
    },
    async getCurvaLife() {
      return query((w, d) => getCurvaLife(w, d));
    },
    async getMovement() {
      return query((w, d) => getMovement(w, d));
    },
    async getVentures() {
      return query((w, d) => getVentures(w, d));
    },
    async getClubAffairs() {
      return query((w, d) => getClubAffairs(w, d));
    },
    async getPurse() {
      return query((w, d) => getPurse(w, d));
    },
    async getEconomy() {
      return query((w, d) => getEconomy(w, d));
    },
    async getSearchIndex() {
      return query((w, d) => getSearchIndex(w, d));
    },
    async getBanners() {
      return query((w, d) => getBanners(w, d));
    },
    async getRestart() {
      return query((w, d) => getRestart(w, d));
    },
    async getMedia() {
      return query((w, d) => getMedia(w, d));
    },
    async getFanbases() {
      return query((w, d) => getFanbases(w, d));
    },
    async getMatchCentre(matchId, sinceSeq) {
      return query((w, d) => liveViews.getMatchCentre(w, d, matchId, sinceSeq));
    },
    async getMatchChronicle(matchId, sinceSeq) {
      return query((w, d) => chronicleViews.getMatchChronicle(w, d, matchId, sinceSeq));
    },
    async getMatchStage(matchId) {
      return query((w, d) => getMatchStage(w, d, PRESENTATION.formations, matchId));
    },
    async listMatchReports() {
      return query((w) => liveViews.listMatchReports(w));
    },
    async getMatchdayPlan(matchId) {
      return query((w, d) => supportViews.getMatchdayPlanView(w, d, matchId));
    },
    async getCurvaPanel() {
      return query((w, d) => supportViews.getCurvaPanelView(w, d));
    },
    async getTrips() {
      return query((w, d) => tripViews.getTripsView(w, d));
    },
    async getJustice() {
      return query((w, d) => getJusticeView(w, d));
    },
    async getInventory() {
      return query((w, d) => getInventoryView(w, d));
    },
  };
}

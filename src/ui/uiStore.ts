/** UI navigation state: current screen, start-menu view and open dialogs. */
import { createStore, useStore } from 'zustand';
import { FANBASES_DEFAULT, type FanbasesUiState } from './screens/fanbases/logic';
import { JUSTICE_DEFAULT, type JusticeUiState } from './screens/justice/logic';
import { BANNERS_DEFAULT, type BannersUiState } from './screens/banners/logic';
import { MEDIA_DEFAULT, type MediaUiState } from './screens/media/logic';

export const SCREENS = [
  'home',
  'inbox',
  'profile',
  'career',
  'ventures',
  'work',
  'group',
  'members',
  'orgchart',
  'curva',
  'fanbases',
  'society',
  'news',
  'standings',
  'results',
  'fixtures',
  'match',
  'matchplan',
  'trips',
  'economy',
  'inventory',
  'banners',
  'justice',
  'cup',
  'honours',
  'club',
  'settings',
  'saves',
] as const;
export type Screen = (typeof SCREENS)[number];
export type StartView = 'menu' | 'new' | 'load' | 'settings';
export type MembersTab = 'current' | 'former';

export interface ClubSeek {
  kind: 'group' | 'footballer';
  id: string;
}

export interface UiState {
  screen: Screen;
  /** Part of the career screen to open on; taken once. */
  careerTab: 'now' | 'roles';
  startView: StartView;
  /** Number of open dialogs (shortcuts such as Continue are paused while > 0). */
  modalCount: number;
  /** Club shown by the club screen; null = the followed club. */
  clubId: string | null;
  /** What was looked for in that page: its row is marked. */
  clubSeek: ClubSeek | null;
  /** Group shown by the group, members and org chart screens; null = the protagonist's. */
  groupId: string | null;
  /** Member profile open in the members screen. */
  memberId: string | null;
  /** That card was asked for, and is still to be brought into view (useArrival). */
  memberSought: boolean;
  /** Current members or who left. */
  membersTab: MembersTab;
  /** Inbox message whose link opened the profile: Back returns to it. */
  returnMessageId: string | null;
  /** Fanbases screen: scope, filter and selected pair. Kept while a club page opened from there is visited. */
  fanbases: FanbasesUiState;
  /** Media screen: tab, news filter and last choices. Kept while other screens are visited. */
  media: MediaUiState;
  /** Tab and filters of the «Pezze» screen. */
  banners: BannersUiState;
  /** Justice screen: tab and trial looked at. Kept while other screens are visited. */
  justice: JusticeUiState;
  /** Screen the club screen returns to with Back. */
  returnScreen: Screen;
  /** Match shown by the match screen; null = the live match, else today's. */
  matchId: string | null;
  /** Match whose plan the plan screen shows; null = the next one. */
  planMatchId: string | null;
  /** Inbox message to open next (set from Home), consumed by the inbox screen. */
  openMessageId: string | null;
  setScreen(screen: Screen): void;
  /** Opens the group screen on a group (from the curva). */
  openGroup(groupId: string | null): void;
  /** Opens the members screen on a member profile (fromMessageId: the message to come back to). */
  openMember(memberId: string, groupId?: string | null, fromMessageId?: string): void;
  /** Opens the card of someone who left the protagonist's group. */
  openFormerMember(memberId: string, fromMessageId?: string): void;
  /** Opens the match screen on a match (live, report), null = default. */
  openMatch(matchId: string | null): void;
  /** Opens the match plan screen on a match (null = the next one). */
  openMatchPlan(matchId: string | null): void;
  /** Opens the inbox on a given message. */
  openMessage(messageId: string): void;
  /** Opens the club screen on a given club (from a table row). */
  openClub(clubId: string, seek?: ClubSeek): void;
  /** Moves to the previous/next section; wraps around. */
  cycleScreen(step: 1 | -1): void;
  setStartView(view: StartView): void;
  addModal(delta: 1 | -1): void;
}

export const uiStore = createStore<UiState>()((set, get) => ({
  screen: 'home',
  careerTab: 'now',
  startView: 'menu',
  modalCount: 0,
  clubId: null,
  groupId: null,
  memberId: null,
  memberSought: false,
  membersTab: 'current',
  returnMessageId: null,
  fanbases: FANBASES_DEFAULT,
  media: MEDIA_DEFAULT,
  banners: BANNERS_DEFAULT,
  justice: JUSTICE_DEFAULT,
  returnScreen: 'home',
  clubSeek: null,
  openMessageId: null,
  matchId: null,
  planMatchId: null,
  setScreen: (screen) =>
    set((s) => ({
      screen,
      fanbases: s.screen === 'club' && screen === s.returnScreen ? s.fanbases : FANBASES_DEFAULT,
      clubId: null,
      clubSeek: null,
      groupId: null,
      memberId: null,
      memberSought: false,
      membersTab: 'current',
      returnMessageId: null,
      matchId: null,
      planMatchId: null,
    })),
  openMatch: (matchId) => set({ screen: 'match', clubId: null, matchId }),
  openMatchPlan: (planMatchId) => set({ screen: 'matchplan', clubId: null, planMatchId }),
  openGroup: (groupId) => set({ screen: 'group', clubId: null, groupId }),
  openMember: (memberId, groupId = null, fromMessageId) => {
    // Moving from profile to profile keeps the way back to the message.
    const { screen, returnMessageId } = get();
    set({
      screen: 'members',
      clubId: null,
      memberId,
      memberSought: true,
      groupId,
      membersTab: 'current',
      returnMessageId: fromMessageId ?? (screen === 'members' ? returnMessageId : null),
    });
  },
  openFormerMember: (memberId, fromMessageId) =>
    set({
      screen: 'members',
      clubId: null,
      memberId,
      memberSought: true,
      groupId: null,
      membersTab: 'former',
      returnMessageId: fromMessageId ?? null,
    }),
  openMessage: (messageId) => set({ screen: 'inbox', clubId: null, returnMessageId: null, openMessageId: messageId }),
  openClub: (clubId, seek) => {
    const { screen, returnScreen } = get();
    set({ screen: 'club', clubId, clubSeek: seek ?? null, returnScreen: screen === 'club' ? returnScreen : screen });
  },
  cycleScreen(step) {
    const i = SCREENS.indexOf(get().screen);
    set({
      screen: SCREENS[(i + step + SCREENS.length) % SCREENS.length] as Screen,
      matchId: null,
      planMatchId: null,
      clubId: null,
      clubSeek: null,
      groupId: null,
      memberId: null,
      memberSought: false,
      membersTab: 'current',
      returnMessageId: null,
    });
  },
  setStartView: (startView) => set({ startView }),
  addModal: (delta) => set((s) => ({ modalCount: Math.max(0, s.modalCount + delta) })),
}));

export function useUiStore<T>(selector: (state: UiState) => T): T {
  return useStore(uiStore, selector);
}

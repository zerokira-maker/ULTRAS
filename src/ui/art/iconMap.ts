/** Which icon stands for what. A new screen, office, action or means of transport takes its line here. */
import type { PanelAction } from '@/data/schemas/matchdayBalance';
import type { InboxKind } from '@/core/world';
import type { Transport } from '@/sim/trips/types';
import type { Sky } from '@/sim/weather/weather';
import type { TodoKind } from '../screens/home/todo';
import type { Screen } from '../uiStore';
import type { IconName } from './icons';

export const SCREEN_ICON: Record<Screen, IconName> = {
  home: 'home', inbox: 'inbox', profile: 'person', career: 'tree', group: 'group', members: 'roster', orgchart: 'chart', curva: 'stand', fanbases: 'fanbases',
  society: 'building', news: 'news', standings: 'ranking', results: 'scoreboard', fixtures: 'calendar', match: 'ball', matchplan: 'plan', trips: 'bus',
  economy: 'coins', inventory: 'key', justice: 'scales', cup: 'cup', honours: 'medal', club: 'badge', settings: 'sliders', saves: 'save',
};

/** By id of the role (roles.json). A role without a line shows a person. */
const ROLE_ICON: Record<string, IconName> = {
  'occasional-fan': 'ticket', 'season-ticket-holder': 'card', 'curva-fan': 'seat', sympathizer: 'heart', 'card-holder': 'idcard', 'active-member': 'active',
  'flag-waver': 'flag', drummer: 'drum', 'banner-keeper': 'banner', 'banner-painter': 'brush', 'materials-keeper': 'box', propaganda: 'leaflet', photographer: 'camera',
  'social-media-manager': 'phone', merchandising: 'shirt', 'tickets-officer': 'ticket', 'trip-organizer': 'bus', 'hq-manager': 'key', 'security-team': 'shield',
  'choreo-officer': 'choreo', 'sector-chant-leader': 'megaphone', 'pezza-keeper': 'guard', treasurer: 'coins', 'choreo-head': 'design', 'recruitment-head': 'recruit',
  'external-relations-head': 'handshake', 'institutional-relations-head': 'institution', 'legal-head': 'scales', 'section-head': 'pin', 'communications-head': 'statement',
  'board-member': 'table', 'chief-chant-leader': 'megaphone', 'vice-leader': 'podium', 'group-leader': 'crown', 'curva-spokesperson': 'mic', 'capo-ultras': 'summit',
};
export const roleIcon = (roleId: string): IconName => ROLE_ICON[roleId] ?? 'person';

export const ACTION_ICON: Record<PanelAction, IconName> = {
  chant: 'chant', choreography: 'choreo', flags: 'flags', clap: 'clap', silence: 'silence', protest: 'protest', answer: 'answer', pyro: 'smoke', banner: 'banner',
};

export const SKY_ICON: Record<Sky, IconName> = { clear: 'clear', cloudy: 'cloudy', rain: 'rain', heavyRain: 'heavyRain' };

export const TRANSPORT_ICON: Record<Transport, IconName> = { coach: 'bus', minivan: 'minivan', car: 'car', train: 'train', plane: 'plane' };

export const MESSAGE_ICON: Record<InboxKind, IconName> = { info: 'info', news: 'news', decision: 'decision', task: 'task' };

export const TODO_ICON: Record<TodoKind, IconName> = { decision: 'decision', task: 'task', match: 'ball', ticket: 'card', stand: 'seat', hub: 'key' };

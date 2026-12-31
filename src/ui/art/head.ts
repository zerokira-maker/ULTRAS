/** Skin and hair of a person: the same wherever he is drawn, in a face (Face.tsx) or on the pitch (render/shotCanvas.ts). */
import { mix, pick, share } from './color';

const SKINS = ['#f0cdb0', '#f0cdb0', '#e8bf9f', '#e8bf9f', '#e8bf9f', '#deb08c', '#deb08c', '#deb08c', '#d09c76', '#d09c76', '#b98560', '#80543b'] as const;
const HAIRS = ['#1d1a1a', '#2b211d', '#2b211d', '#3c2a20', '#3c2a20', '#54392a', '#6e4c33', '#a57a4a', '#8a4527'] as const;
/** West African footballers: their own range of skins, dark hair and eyes. Every other country shares the general one. */
const DEEP = new Set(['NG', 'SN', 'CI', 'GH', 'CM', 'ML']);
const DEEP_SKINS = ['#9a6643', '#80543b', '#80543b', '#6b4430', '#6b4430', '#573727'] as const;
const DEEP_CUTS = ['buzz', 'buzz', 'crop', 'crop', 'curly'] as const;
const CUTS = {
  office: ['crop', 'crop', 'side', 'buzz'],
  m: ['crop', 'crop', 'buzz', 'side', 'side', 'quiff', 'curly', 'long'],
  f: ['straight', 'straight', 'bob', 'tail', 'curls', 'fringe', 'side'],
} as const;
export type Cut = (typeof CUTS)['m' | 'f' | 'office'][number];

export interface HeadProps {
  id: string;
  age: number;
  gender: 'm' | 'f';
  nationality?: string | undefined;
  /** Presidents and coaches: soberer cuts. */
  office?: boolean;
}

export interface Head {
  skin: string;
  hair: string;
  cut: Cut;
  /** 0-1: above 0.75 only the sides are left. */
  bald: number;
  /** Dark eyes go with it. */
  deepSkin: boolean;
}

const share01 = (v: number) => Math.min(1, Math.max(0, v));

/** Traits fixed for life by the id; the age greys the hair and moves the hairline back. */
export function headOf({ id, age, gender, nationality, office = false }: HeadProps): Head {
  const man = gender === 'm';
  const deepSkin = nationality !== undefined && DEEP.has(nationality);
  const natural = deepSkin ? HAIRS[0] : pick(id, 'hair', HAIRS);
  const greysAt = 38 + share(id, 'grey') * 16;
  const balding = man && share(id, 'bald') < 0.42 ? 0.6 + share(id, 'baldness') * 0.5 : 0.15;
  return {
    skin: pick(id, 'skin', deepSkin ? DEEP_SKINS : SKINS),
    hair: mix(natural, '#c9cbce', share01((age - greysAt) / 20) * 0.88),
    cut: deepSkin && man ? pick(id, 'cut', DEEP_CUTS) : pick(id, 'cut', CUTS[man && office ? 'office' : gender]),
    bald: man ? share01((age - 26) / 34) * balding : 0,
    deepSkin,
  };
}

import type { Gender } from '@/data/schemas/people';
import { useGameStore } from '../store/gameStore';
import { clubColors } from './ClubCrest';
import { Face, type FaceProps } from './Face';

export interface FacePerson {
  /** Null for who runs a club: they are known by name. */
  id: string | null;
  name: string;
  age: number;
  /** The presidents and the coaches of the game are all men. */
  gender?: Gender;
  nationality?: string;
}

/** The protagonist has the same id in every game: his face comes from the name, so that it can be seen while he is made. */
export const ownFaceId = (name: string): string => `me:${name}`;

/** The face of somebody of the game, in the colours of the club followed (or of `clubId`). */
export function PersonFace({ person, size, wear, clubId }: { person: FacePerson; size: number; wear?: FaceProps['wear']; clubId?: string }) {
  const followed = useGameStore((s) => s.snapshot?.followedClub.id ?? '');
  const me = useGameStore((s) => s.snapshot?.protagonist.id ?? null);
  const id = person.id === null ? `npc:${person.name}` : person.id === me ? ownFaceId(person.name) : person.id;
  return <Face id={id} age={person.age} gender={person.gender ?? 'm'} colors={clubColors(clubId ?? followed)} size={size} wear={wear} nationality={person.nationality} />;
}

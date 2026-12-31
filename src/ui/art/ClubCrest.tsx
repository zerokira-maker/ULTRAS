import clubsFile from '@/data/world/clubs.json';
import { Crest } from './Crest';

const CLUBS = new Map(clubsFile.clubs.map((c) => [c.id, { name: c.name, colors: c.colors as [string, string] }]));

export const clubColors = (id: string): [string, string] => CLUBS.get(id)?.colors ?? ['#7f9ccf', '#323847'];

/** The crest of a club by its id. `label` only where no name is written next to it. */
export function ClubCrest({ id, size = 20, label }: { id: string; size?: number; label?: string }) {
  const club = CLUBS.get(id);
  return club ? <Crest id={id} name={club.name} colors={club.colors} size={size} {...(label ? { label } : {})} /> : null;
}

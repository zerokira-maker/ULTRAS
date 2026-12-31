import { useGameStore } from '../store/gameStore';
import { clubColors } from './ClubCrest';
import { Patch } from './Patch';

const INLINE = { display: 'inline-block', verticalAlign: 'middle', lineHeight: 0, marginInlineEnd: '0.5rem' } as const;

/** The patch of a group of our curva: the colours are those of the club. */
export function GroupPatch({ id, name, size = 28, inline = false }: { id: string; name: string; size?: number; inline?: boolean }) {
  const clubId = useGameStore((s) => s.snapshot?.followedClub.id ?? '');
  const patch = <Patch id={id} name={name} colors={clubColors(clubId)} size={size} />;
  return inline ? <span style={INLINE}>{patch}</span> : patch;
}

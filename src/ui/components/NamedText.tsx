import type { ReactNode } from 'react';
import type { MessagePerson } from '@/core/world';
import { uiStore } from '../uiStore';
import { FocusRegion } from './FocusRegion';
import { NameLink } from './NameLink';
import { splitNames } from './splitNames';

/**
 * A paragraph (or heading) with the people it names linked to their profile.
 * A block with links is a focus group as wide as the panel: the arrows could
 * not find a lone narrow name from the wide buttons around it.
 */
export function NamedText({
  as: Tag = 'p',
  slot,
  text,
  people,
  messageId,
  className,
  testId,
  after,
}: {
  as?: 'p' | 'h2';
  /** Tells apart the blocks of one message (focus key). */
  slot: string;
  text: string;
  people: readonly MessagePerson[] | undefined;
  /** The inbox message to come back to. */
  messageId: string;
  className?: string;
  testId?: string;
  /** Plain content after the sentence, in the same block. */
  after?: ReactNode;
}) {
  const parts = splitNames(text, people ?? []);
  const block = (
    <Tag className={className} data-testid={testId}>
      {parts.map(({ text: piece, person }, i) =>
        person ? (
          <NameLink
            key={i}
            onPress={() =>
              person.former
                ? uiStore.getState().openFormerMember(person.id, messageId)
                : uiStore.getState().openMember(person.id, person.groupId, messageId)
            }
          >
            {piece}
          </NameLink>
        ) : (
          piece
        ),
      )}
      {after}
    </Tag>
  );
  if (!parts.some((p) => p.person)) return block;
  const focusKey = `names-${messageId}-${slot}`;
  return (
    <FocusRegion key={focusKey} focusKey={focusKey}>
      {block}
    </FocusRegion>
  );
}

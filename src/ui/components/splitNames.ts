import type { MessagePerson } from '@/core/world';

export interface TextPart {
  text: string;
  /** Set when this part is the name of a character. */
  person?: MessagePerson;
}

/** Cuts a sentence around the names it contains, the longest name first. */
export function splitNames(text: string, people: readonly MessagePerson[]): TextPart[] {
  let parts: TextPart[] = text ? [{ text }] : [];
  for (const person of [...people].sort((a, b) => b.name.length - a.name.length)) {
    if (!person.name) continue;
    parts = parts.flatMap((part) => {
      if (part.person) return [part];
      return part.text
        .split(person.name)
        .flatMap((piece, i): TextPart[] => [
          ...(i > 0 ? [{ text: person.name, person }] : []),
          ...(piece ? [{ text: piece }] : []),
        ]);
    });
  }
  return parts;
}

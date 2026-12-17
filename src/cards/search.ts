import type { Flashcard } from '@/src/db/types';
import { stripRichMarkup } from '@/src/text/parseRichText';

/**
 * True when the card's source, translation or example contains the query.
 * Case is ignored, and so are spaces around the query. The example is also
 * searched without its formatting markup (bold, colour, direction).
 */
export function matchesQuery(card: Flashcard, query: string): boolean {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return true;
  return (
    card.sourceText.toLocaleLowerCase().includes(q) ||
    card.destinationText.toLocaleLowerCase().includes(q) ||
    card.exampleText.toLocaleLowerCase().includes(q) ||
    stripRichMarkup(card.exampleText).toLocaleLowerCase().includes(q)
  );
}

export function filterCards(cards: Flashcard[], query: string): Flashcard[] {
  if (!query.trim()) return cards;
  return cards.filter((card) => matchesQuery(card, query));
}

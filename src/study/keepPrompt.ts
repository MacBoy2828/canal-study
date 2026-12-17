import type { Deck, Flashcard } from '@/src/db/types';

/** Identifies a pair including its names, so a rename counts as a change. */
export function deckKey(deck: Deck | null): string | null {
  return deck ? `${deck.id}\u0000${deck.sourceLanguage}\u0000${deck.destinationLanguage}` : null;
}

/**
 * Whether the card on screen can stay after the pool was reloaded (for
 * example when coming back to the Study tab). It stays when the same pair
 * is still active and the card is still in study with the same text;
 * otherwise (deleted, archived, edited, other pair) a new card is drawn.
 */
export function canKeepCard(
  shown: Flashcard | null,
  shownDeckKey: string | null,
  activeDeckKey: string | null,
  pool: readonly Flashcard[]
): boolean {
  if (!shown || shownDeckKey === null || shownDeckKey !== activeDeckKey) return false;
  const fresh = pool.find((card) => card.id === shown.id);
  return (
    !!fresh &&
    fresh.sourceText === shown.sourceText &&
    fresh.destinationText === shown.destinationText &&
    fresh.exampleText === shown.exampleText
  );
}

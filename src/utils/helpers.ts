/**
 * helpers.ts
 *
 * Small, pure, stateless utility functions shared across services and
 * tools. Kept free of any domain-specific business logic - anything that
 * touches menu/order rules belongs in services/ or tools/ instead.
 */

import { randomUUID } from "crypto";

/** Generates a session identifier. Wrapping crypto.randomUUID keeps the
 * ID-generation strategy swappable in one place. */
export function generateSessionId(): string {
  return randomUUID();
}

/** Returns an ISO-8601 timestamp string, used consistently across
 * SessionState and ConversationTurn so all timestamps are comparable. */
export function nowIso(): string {
  return new Date().toISOString();
}

/** Case/whitespace-insensitive string comparison, used throughout intent
 * matching and menu lookups so "Paneer Tikka", "paneer tikka", and
 * "  Paneer Tikka " are all treated as equivalent. */
export function normalize(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Computes a simple token-overlap similarity score between two strings,
 * used by findMenuItem for fuzzy matching (e.g. "briyani" -> "biryani"-
 * adjacent typo tolerance without pulling in an NLP dependency). */
export function similarityScore(a: string, b: string): number {
  const tokensA = new Set(normalize(a).split(" "));
  const tokensB = new Set(normalize(b).split(" "));
  let overlap = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) overlap += 1;
  }
  const denominator = Math.max(tokensA.size, tokensB.size, 1);
  return overlap / denominator;
}

/** Formats a number as an Indian Rupee price string, e.g. 220 -> "₹220". */
export function formatPrice(amount: number): string {
  return `₹${amount.toFixed(0)}`;
}

/** Clamps a quantity into a sane, positive integer range. Used to guard
 * against negative or absurd quantities from misparsed input. */
export function clampQuantity(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(Math.max(Math.round(value), min), max);
}

/** Extracts the first integer found in a string, if any - used as a
 * fallback numeric parser for entity extraction (e.g. "add 3 cokes"). */
export function extractFirstNumber(text: string): number | undefined {
  const match = text.match(/-?\d+/);
  if (!match) return undefined;
  return parseInt(match[0], 10);
}

/** Maps common spelled-out number words to integers, since customers
 * frequently say "two" rather than "2". */
const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  a: 1,
  an: 1,
  single: 1,
  double: 2,
  couple: 2,
};

/** Parses a quantity from natural language text, checking spelled-out
 * numbers before falling back to digit extraction. Returns undefined if
 * no quantity signal is present at all. */
export function parseQuantityFromText(text: string): number | undefined {
  const normalized = normalize(text);
  for (const [word, value] of Object.entries(WORD_NUMBERS)) {
    const pattern = new RegExp(`\\b${word}\\b`);
    if (pattern.test(normalized)) return value;
  }
  return extractFirstNumber(normalized);
}

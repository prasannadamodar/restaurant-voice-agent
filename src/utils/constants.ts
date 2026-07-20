/**
 * constants.ts
 *
 * Centralized magic-number / magic-string free zone. Anything that could
 * reasonably change (thresholds, default quantities, low-stock cutoffs)
 * lives here instead of being inlined across the codebase.
 */

/** Default quantity applied when a customer orders an item without
 * specifying a number (e.g. "Add Paneer Tikka"). */
export const DEFAULT_ORDER_QUANTITY = 1;

/** Minimum confidence score (0-1) required before the orchestrator will
 * act on an intent without asking for clarification. */
export const MIN_INTENT_CONFIDENCE = 0.55;

/** Stock level at or below which the agent proactively warns the
 * customer that an item is running low. */
export const LOW_STOCK_THRESHOLD = 5;

/** Maximum quantity of a single item allowed per order line, to guard
 * against nonsensical input (e.g. "add 999 biryanis"). */
export const MAX_ITEM_QUANTITY = 20;

/** Path (relative to project root) to the menu dataset. */
export const MENU_DATA_PATH = "src/data/menu.json";

/** Words that signal the customer is correcting or revising their
 * previous statement, used by the intent recognizer to boost recency
 * weighting of context. */
export const CORRECTION_KEYWORDS = ["actually", "wait", "no i meant", "i mean", "sorry"];

/** Words/phrases that indicate an anaphoric reference to the last
 * discussed item, rather than a newly named item. */
export const ANAPHORA_KEYWORDS = ["it", "that", "the last one", "this", "one more", "another one"];

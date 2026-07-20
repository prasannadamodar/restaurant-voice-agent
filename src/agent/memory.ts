/**
 * memory.ts
 *
 * A thin, focused abstraction over conversation history for retrieval
 * purposes - separate from StateManager (which owns writes) and
 * ContextManager (which resolves references). Memory is read-oriented:
 * it answers questions like "what did we last recommend?" or "has the
 * customer already ordered this item?" without exposing raw history
 * manipulation to the orchestrator.
 */

import { ConversationTurn, Intent, SessionState } from "../types/conversation";

export class Memory {
  /** Returns the most recent turn matching a given intent, if any -
   * e.g. used to recall the last recommendation made. */
  findLastTurnByIntent(session: SessionState, intent: Intent): ConversationTurn | undefined {
    for (let i = session.history.length - 1; i >= 0; i -= 1) {
      if (session.history[i].intent === intent) {
        return session.history[i];
      }
    }
    return undefined;
  }

  /** Returns true if the customer already has the given menu item in
   * their order - used to phrase responses like "I've added another
   * Paneer Tikka" vs "I've added Paneer Tikka" naturally. */
  hasOrderedBefore(session: SessionState, menuItemId: string): boolean {
    return session.order.items.some((line) => line.menuItemId === menuItemId);
  }

  /** Returns the last N turns, formatted as a simple transcript string -
   * useful for debugging/logging conversational context at a glance. */
  formatRecentHistory(session: SessionState, count = 5): string {
    return session.history
      .slice(Math.max(0, session.history.length - count))
      .map((turn) => `${turn.speaker}: ${turn.text}`)
      .join("\n");
  }
}

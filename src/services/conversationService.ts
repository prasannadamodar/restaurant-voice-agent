/**
 * conversationService.ts
 *
 * Handles the mechanics of recording conversation turns. Kept separate
 * from StateManager so "how a turn is recorded/formatted" is decoupled
 * from "how session state as a whole is stored and retrieved".
 */

import { ConversationTurn, Intent } from "../types/conversation";
import { nowIso } from "../utils/helpers";

export class ConversationService {
  /** Builds a new ConversationTurn record. turnId is supplied by the
   * caller (StateManager) since it needs to know the current history
   * length to increment correctly. */
  createTurn(turnId: number, speaker: "customer" | "agent", text: string, intent?: Intent): ConversationTurn {
    return {
      turnId,
      timestamp: nowIso(),
      speaker,
      text,
      intent,
    };
  }

  /** Returns the most recent N turns - useful for building a bounded
   * context window rather than passing the entire history to every
   * reasoning step. */
  getRecentTurns(history: ConversationTurn[], count: number): ConversationTurn[] {
    return history.slice(Math.max(0, history.length - count));
  }
}

/**
 * contextManager.ts
 *
 * Resolves ambiguous, context-dependent references in a customer's
 * utterance against the current SessionState. This is what allows the
 * agent to correctly handle turns like:
 *
 *   "Add Paneer Tikka."
 *   "Actually make it two."     <- "it" resolves to Paneer Tikka
 *   "Remove that."              <- "that" resolves to Paneer Tikka
 *
 * without the customer having to repeat the item name every time.
 */

import { ExtractedEntities } from "../types/conversation";
import { MenuItem } from "../types/menu";
import { SessionState } from "../types/conversation";
import { FindMenuItemTool } from "../tools/findMenuItem";

export interface ResolvedReference {
  /** True if we successfully identified a concrete target item. */
  resolved: boolean;
  item?: MenuItem;
  /** Candidates to present to the user if resolution was ambiguous. */
  candidates: MenuItem[];
  /** True if resolution required falling back to conversational memory
   * (lastReferencedItem) rather than an explicit name in this turn. */
  usedMemory: boolean;
}

export class ContextManager {
  constructor(
    private readonly findMenuItemTool: FindMenuItemTool
  ) {}

  /**
   * Resolves the target menu item for the current turn, given extracted
   * entities and the session's conversational memory.
   *
   * Resolution order:
   *  1. If the utterance is anaphoric ("it", "that") and we have a
   *     lastReferencedItem, use that directly.
   *  2. If an explicit item name was extracted, resolve it via
   *     FindMenuItemTool (exact -> substring -> fuzzy matching).
   *  3. If neither yields a confident match, fall back to
   *     lastReferencedItem as a best-effort guess (still surfaced as
   *     `usedMemory: true` so the orchestrator/response layer can hedge
   *     appropriately if needed).
   */
  resolveItemReference(entities: ExtractedEntities, session: SessionState): ResolvedReference {
    const wantsMemory = entities.isAnaphoric === true;

    if (wantsMemory && session.lastReferencedItem) {
      return { resolved: true, item: session.lastReferencedItem, candidates: [], usedMemory: true };
    }

    if (entities.itemName) {
      const result = this.findMenuItemTool.execute({ query: entities.itemName });
      if (result.resolved && result.item) {
        return { resolved: true, item: result.item, candidates: [], usedMemory: false };
      }
      if (result.candidates.length > 0) {
        return { resolved: false, candidates: result.candidates, usedMemory: false };
      }
    }

    if (session.lastReferencedItem) {
      return { resolved: true, item: session.lastReferencedItem, candidates: [], usedMemory: true };
    }

    return { resolved: false, candidates: [], usedMemory: false };
  }
}

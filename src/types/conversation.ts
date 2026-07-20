/**
 * conversation.ts
 *
 * Types for conversational state: intents, turns, memory, and the overall
 * session object that the orchestrator threads through every request.
 */

import { MenuItem } from "./menu";
import { Order } from "./order";

/** The full set of intents the IntentRecognizer can classify a transcript
 * into. Kept as a string enum for readable logs/tests. */
export enum Intent {
  Greeting = "GREETING",
  AskMenu = "ASK_MENU",
  Recommendation = "RECOMMENDATION",
  MenuQuestion = "MENU_QUESTION",
  AvailabilityCheck = "AVAILABILITY_CHECK",
  OrderItem = "ORDER_ITEM",
  ModifyQuantity = "MODIFY_QUANTITY",
  RemoveItem = "REMOVE_ITEM",
  OrderSummary = "ORDER_SUMMARY",
  CancelOrder = "CANCEL_ORDER",
  Checkout = "CHECKOUT",
  Goodbye = "GOODBYE",
  Unknown = "UNKNOWN",
}

/** Entities extracted from a transcript by the mock LLM / intent layer.
 * All fields are optional since a given utterance may only populate a
 * subset (e.g. "make it two" only populates `quantity`). */
export interface ExtractedEntities {
  itemName?: string;
  quantity?: number;
  category?: string;
  dietaryFilter?: "vegan" | "spicy";
  /** True when the utterance uses an anaphoric reference like "it",
   * "that", "the last one" - signals the orchestrator to resolve against
   * ContextManager.lastReferencedItem rather than a named item. */
  isAnaphoric?: boolean;
}

/** Output of the intent recognition step - the "reasoning" hand-off
 * between raw transcript and orchestrator action. */
export interface IntentRecognitionResult {
  intent: Intent;
  entities: ExtractedEntities;
  /** 0-1 rough confidence score, used for clarification fallback. */
  confidence: number;
  rawTranscript: string;
}

/** A single turn in the conversation, recorded for memory/debugging and
 * to allow the response generator to avoid repeating itself. */
export interface ConversationTurn {
  turnId: number;
  timestamp: string;
  speaker: "customer" | "agent";
  text: string;
  intent?: Intent;
}

/** Represents an outstanding question the agent asked the customer that
 * must be resolved before certain intents can proceed (e.g. "Which item
 * did you mean?"). */
export interface PendingClarification {
  reason: "ambiguous_item" | "ambiguous_quantity" | "missing_item_reference";
  prompt: string;
  /** Candidate items the clarification is choosing between, if relevant. */
  candidates?: MenuItem[];
}

/**
 * The full session state object. This is the single mutable aggregate
 * that persists across turns for a given session id and is what makes
 * the agent "stateful" rather than stateless request/response.
 */
export interface SessionState {
  sessionId: string;
  createdAt: string;
  updatedAt: string;
  order: Order;
  history: ConversationTurn[];
  /** The last menu item explicitly referenced (ordered, asked about,
   * recommended) - used to resolve anaphora like "add one more" or
   * "remove that". */
  lastReferencedItem: MenuItem | null;
  pendingClarification: PendingClarification | null;
}

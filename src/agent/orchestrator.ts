/**
 * orchestrator.ts
 *
 * THE BRAIN of the voice agent.
 *
 * Every customer transcript flows through this single entry point
 * (handleTurn), which is responsible for the full pipeline:
 *
 *   transcript
 *     -> intent recognition (reasoning)
 *     -> context resolution (memory)
 *     -> tool calling
 *     -> state update
 *     -> response generation
 *
 * No business logic lives in app.ts or main.ts - they are purely wiring
 * and I/O. This keeps the orchestrator independently testable and makes
 * it the natural place to later add cross-cutting concerns (telemetry,
 * guardrails, multi-agent handoff) without touching the CLI layer.
 */

import { Intent, IntentRecognitionResult, SessionState } from "../types/conversation";
import { IntentRecognizer } from "./intentRecognizer";
import { ContextManager } from "./contextManager";
import { StateManager } from "./stateManager";
import { ResponseGenerator } from "./responseGenerator";

import { MenuService } from "../services/menuService";
import { OrderService } from "../services/orderService";

import { CheckAvailabilityTool } from "../tools/checkAvailability";
import { FindMenuItemTool } from "../tools/findMenuItem";
import { AddToOrderTool } from "../tools/addToOrder";
import { ModifyOrderTool } from "../tools/modifyOrder";
import { GetOrderSummaryTool } from "../tools/getOrderSummary";
import { RecommendItemsTool } from "../tools/recommendItems";

import { MenuCategory } from "../types/menu";
import { rootLogger } from "../utils/logger";
import { clampQuantity } from "../utils/helpers";
import { MAX_ITEM_QUANTITY } from "../utils/constants";

const logger = rootLogger.child("Orchestrator");

/** Every orchestration cycle returns this uniform result shape,
 * regardless of which intent branch was taken - simplifies app.ts to a
 * single "print result.spokenText" call after speak(). */
export interface OrchestrationResult {
  sessionId: string;
  intent: Intent;
  spokenText: string;
  session: SessionState;
}

export class Orchestrator {
  private readonly checkAvailabilityTool: CheckAvailabilityTool;
  private readonly findMenuItemTool: FindMenuItemTool;
  private readonly addToOrderTool: AddToOrderTool;
  private readonly modifyOrderTool: ModifyOrderTool;
  private readonly getOrderSummaryTool: GetOrderSummaryTool;
  private readonly recommendItemsTool: RecommendItemsTool;
  private readonly contextManager: ContextManager;

  constructor(
    private readonly intentRecognizer: IntentRecognizer,
    private readonly stateManager: StateManager,
    private readonly responseGenerator: ResponseGenerator,
    private readonly menuService: MenuService,
    private readonly orderService: OrderService
  ) {
    this.findMenuItemTool = new FindMenuItemTool(this.menuService);
    this.checkAvailabilityTool = new CheckAvailabilityTool(this.menuService);
    this.addToOrderTool = new AddToOrderTool(this.menuService, this.orderService);
    this.modifyOrderTool = new ModifyOrderTool(this.menuService, this.orderService);
    this.getOrderSummaryTool = new GetOrderSummaryTool();
    this.recommendItemsTool = new RecommendItemsTool(this.menuService);
    this.contextManager = new ContextManager(this.findMenuItemTool);
  }

  /** Starts a new conversational session. */
  startSession(): SessionState {
    return this.stateManager.createSession();
  }

  /**
   * The main pipeline entry point. Takes a raw (already "transcribed")
   * customer utterance and a session id, and returns the agent's spoken
   * response along with the updated session state.
   */
  async handleTurn(sessionId: string, transcript: string): Promise<OrchestrationResult> {
    let session = this.requireSession(sessionId);
    session = this.stateManager.recordTurn(sessionId, "customer", transcript);

    // If we're mid-clarification, prioritize resolving it before normal
    // intent routing - the customer's next utterance is almost certainly
    // an answer to our question, not a brand new request.
    if (session.pendingClarification) {
      return this.resolveClarification(session, transcript);
    }

    const recognition = await this.intentRecognizer.recognize(transcript, session);
    logger.info("Turn received", { sessionId, transcript, intent: recognition.intent });

    if (!this.intentRecognizer.isConfident(recognition) && recognition.intent !== Intent.Unknown) {
      // Low confidence but at least a plausible guess - proceed but log
      // for observability; a stricter production system might branch to
      // a clarification here too.
      logger.debug("Low confidence intent, proceeding cautiously", { confidence: recognition.confidence });
    }

    return this.routeIntent(session, recognition);
  }

  /** Dispatches to the correct handler based on classified intent. This
   * switch is the "reasoning -> tool calling" hand-off point. */
  private async routeIntent(session: SessionState, recognition: IntentRecognitionResult): Promise<OrchestrationResult> {
    switch (recognition.intent) {
      case Intent.Greeting:
        return this.finalize(session, recognition.intent, this.responseGenerator.greeting());

      case Intent.Goodbye:
        return this.finalize(session, recognition.intent, this.responseGenerator.goodbye(session.order));

      case Intent.AskMenu:
        return this.handleAskMenu(session, recognition);

      case Intent.Recommendation:
        return this.handleRecommendation(session, recognition);

      case Intent.MenuQuestion:
        return this.handleMenuQuestion(session, recognition);

      case Intent.AvailabilityCheck:
        return this.handleAvailabilityCheck(session, recognition);

      case Intent.OrderItem:
        return this.handleOrderItem(session, recognition);

      case Intent.ModifyQuantity:
        return this.handleModifyQuantity(session, recognition);

      case Intent.RemoveItem:
        return this.handleRemoveItem(session, recognition);

      case Intent.OrderSummary:
        return this.handleOrderSummary(session);

      case Intent.CancelOrder:
        return this.handleCancelOrder(session);

      case Intent.Checkout:
        return this.handleCheckout(session);

      case Intent.Unknown:
      default:
        return this.finalize(session, Intent.Unknown, this.responseGenerator.unknown());
    }
  }

  // ---------------------------------------------------------------------
  // Intent handlers
  // ---------------------------------------------------------------------

  private handleAskMenu(session: SessionState, recognition: IntentRecognitionResult): OrchestrationResult {
    const category = this.parseCategory(recognition.entities.category);
    const items = this.menuService.getAll(category);
    return this.finalize(session, recognition.intent, this.responseGenerator.menuOverview(items));
  }

  private handleRecommendation(session: SessionState, recognition: IntentRecognitionResult): OrchestrationResult {
    const result = this.recommendItemsTool.execute({
      dietaryFilter: recognition.entities.dietaryFilter,
      category: this.parseCategory(recognition.entities.category),
    });

    let updatedSession = session;
    if (result.items.length > 0) {
      updatedSession = this.stateManager.setLastReferencedItem(session.sessionId, result.items[0]);
    }

    return this.finalize(updatedSession, recognition.intent, this.responseGenerator.recommendation(result));
  }

  private handleMenuQuestion(session: SessionState, recognition: IntentRecognitionResult): OrchestrationResult {
    const filter = recognition.entities.dietaryFilter;
    if (!filter) {
      // Fall back to a general menu overview if we couldn't detect a
      // specific dietary filter from the question.
      return this.handleAskMenu(session, recognition);
    }
    const items = this.menuService.getByDietaryFilter(filter);
    return this.finalize(session, recognition.intent, this.responseGenerator.menuQuestionDietary(items, filter));
  }

  private handleAvailabilityCheck(session: SessionState, recognition: IntentRecognitionResult): OrchestrationResult {
    const query = recognition.entities.itemName;
    if (!query) {
      return this.finalize(session, recognition.intent, this.responseGenerator.noActiveReference());
    }

    const result = this.checkAvailabilityTool.execute({ itemName: query });

    let updatedSession = session;
    if (result.item) {
      updatedSession = this.stateManager.setLastReferencedItem(session.sessionId, result.item);
    }

    return this.finalize(updatedSession, recognition.intent, this.responseGenerator.availability(result, query));
  }

  private handleOrderItem(session: SessionState, recognition: IntentRecognitionResult): OrchestrationResult {
    const reference = this.contextManager.resolveItemReference(recognition.entities, session);

    if (!reference.resolved) {
      return this.requestItemClarification(session, recognition, reference.candidates);
    }

    const item = reference.item!;
    const quantity = clampQuantity(recognition.entities.quantity ?? 1, 1, MAX_ITEM_QUANTITY);

    const result = this.addToOrderTool.execute(session.order, { itemId: item.id, quantity });

    let updatedSession = this.stateManager.updateOrder(session.sessionId, result.order);
    updatedSession = this.stateManager.setLastReferencedItem(session.sessionId, item);

    return this.finalize(updatedSession, recognition.intent, this.responseGenerator.orderMutation(result));
  }

  private handleModifyQuantity(session: SessionState, recognition: IntentRecognitionResult): OrchestrationResult {
    if (session.order.items.length === 0) {
      return this.finalize(session, recognition.intent, this.responseGenerator.emptyOrderError());
    }

    const reference = this.contextManager.resolveItemReference(recognition.entities, session);

    if (!reference.resolved) {
      return this.requestItemClarification(session, recognition, reference.candidates);
    }

    const item = reference.item!;
    const rawQuantity = recognition.entities.quantity;

    if (rawQuantity !== undefined && rawQuantity < 0) {
      return this.finalize(session, recognition.intent, this.responseGenerator.negativeQuantityError());
    }

    // "add one more" style phrasing means increment relative to current
    // quantity, whereas "make it two" / explicit numbers mean an
    // absolute set. We detect increment intent via the raw transcript.
    const isIncrement = /\bmore\b|\banother\b/.test(recognition.rawTranscript.toLowerCase());
    const existingLine = this.orderService.findLine(session.order, item.id);

    let targetQuantity: number;
    if (isIncrement) {
      const currentQty = existingLine?.quantity ?? 0;
      targetQuantity = currentQty + (rawQuantity ?? 1);
    } else if (rawQuantity !== undefined) {
      targetQuantity = rawQuantity;
    } else {
      // No quantity information at all - ask for clarification rather
      // than guessing.
      const updatedSession = this.stateManager.setPendingClarification(session.sessionId, {
        reason: "ambiguous_quantity",
        prompt: `How many ${item.name} would you like?`,
      });
      return this.finalize(updatedSession, recognition.intent, this.responseGenerator.clarification({
        reason: "ambiguous_quantity",
        prompt: `How many ${item.name} would you like?`,
      }));
    }

    const result = this.modifyOrderTool.execute(session.order, {
      itemId: item.id,
      action: "set_quantity",
      quantity: targetQuantity,
    });

    let updatedSession = this.stateManager.updateOrder(session.sessionId, result.order);
    updatedSession = this.stateManager.setLastReferencedItem(session.sessionId, item);

    return this.finalize(updatedSession, recognition.intent, this.responseGenerator.orderMutation(result));
  }

  private handleRemoveItem(session: SessionState, recognition: IntentRecognitionResult): OrchestrationResult {
    if (session.order.items.length === 0) {
      return this.finalize(session, recognition.intent, this.responseGenerator.emptyOrderError());
    }

    const reference = this.contextManager.resolveItemReference(recognition.entities, session);

    if (!reference.resolved) {
      return this.requestItemClarification(session, recognition, reference.candidates);
    }

    const item = reference.item!;
    const result = this.modifyOrderTool.execute(session.order, { itemId: item.id, action: "remove" });

    let updatedSession = this.stateManager.updateOrder(session.sessionId, result.order);
    updatedSession = this.stateManager.setLastReferencedItem(session.sessionId, item);

    return this.finalize(updatedSession, recognition.intent, this.responseGenerator.orderMutation(result));
  }

  private handleOrderSummary(session: SessionState): OrchestrationResult {
    const summary = this.getOrderSummaryTool.execute(session.order);
    return this.finalize(session, Intent.OrderSummary, this.responseGenerator.orderSummary(summary));
  }

  private handleCancelOrder(session: SessionState): OrchestrationResult {
    const cancelledOrder = this.orderService.cancel(session.order);
    const updatedSession = this.stateManager.updateOrder(session.sessionId, cancelledOrder);
    return this.finalize(updatedSession, Intent.CancelOrder, this.responseGenerator.orderCancelled());
  }

  private handleCheckout(session: SessionState): OrchestrationResult {
    const summary = this.getOrderSummaryTool.execute(session.order);
    if (summary.isEmpty) {
      return this.finalize(session, Intent.Checkout, this.responseGenerator.checkout(summary));
    }
    const completedOrder = this.orderService.complete(session.order);
    const updatedSession = this.stateManager.updateOrder(session.sessionId, completedOrder);
    return this.finalize(updatedSession, Intent.Checkout, this.responseGenerator.checkout(summary));
  }

  // ---------------------------------------------------------------------
  // Clarification handling
  // ---------------------------------------------------------------------

  /** Sets a pending clarification and returns a question to the user
   * rather than guessing at an ambiguous item reference. */
  private requestItemClarification(
    session: SessionState,
    recognition: IntentRecognitionResult,
    candidates: ReturnType<typeof this.contextManager.resolveItemReference>["candidates"]
  ): OrchestrationResult {
    const prompt = recognition.entities.itemName
      ? `I couldn't find "${recognition.entities.itemName}" on our menu.`
      : "Which item did you mean?";

    const clarification = { reason: "ambiguous_item" as const, prompt, candidates };
    const updatedSession = this.stateManager.setPendingClarification(session.sessionId, clarification);

    return this.finalize(updatedSession, recognition.intent, this.responseGenerator.clarification(clarification));
  }

  /**
   * When a pendingClarification exists, this handler treats the new
   * transcript as an answer to that clarification (typically naming one
   * of the candidate items) rather than routing it through normal intent
   * classification.
   */
  private async resolveClarification(session: SessionState, transcript: string): Promise<OrchestrationResult> {
    const clarification = session.pendingClarification!;

    if (clarification.reason === "ambiguous_quantity") {
      // Re-run recognition just for quantity extraction on this reply.
      const recognition = await this.intentRecognizer.recognize(transcript, session);
      const quantity = recognition.entities.quantity;
      const item = session.lastReferencedItem;

      const clearedSession = this.stateManager.setPendingClarification(session.sessionId, null);

      if (quantity === undefined || !item) {
        return this.finalize(clearedSession, Intent.ModifyQuantity, this.responseGenerator.unknown());
      }

      const result = this.modifyOrderTool.execute(clearedSession.order, {
        itemId: item.id,
        action: "set_quantity",
        quantity,
      });
      const updatedSession = this.stateManager.updateOrder(session.sessionId, result.order);
      return this.finalize(updatedSession, Intent.ModifyQuantity, this.responseGenerator.orderMutation(result));
    }

    // ambiguous_item / missing_item_reference: try to match the reply
    // against the candidate list first (fast path), then fall back to a
    // fresh findMenuItem search against the full menu.
    const clearedSession = this.stateManager.setPendingClarification(session.sessionId, null);

    const candidateMatch = (clarification.candidates ?? []).find((c) =>
      transcript.toLowerCase().includes(c.name.toLowerCase())
    );

    const resolvedItem = candidateMatch ?? this.findMenuItemTool.execute({ query: transcript }).item;

    if (!resolvedItem) {
      return this.finalize(clearedSession, Intent.Unknown, this.responseGenerator.itemNotFound(transcript));
    }

    // Default to treating the clarified item as an order-item action,
    // which is the most common reason clarification was triggered.
    const result = this.addToOrderTool.execute(clearedSession.order, { itemId: resolvedItem.id, quantity: 1 });
    let updatedSession = this.stateManager.updateOrder(session.sessionId, result.order);
    updatedSession = this.stateManager.setLastReferencedItem(session.sessionId, resolvedItem);

    return this.finalize(updatedSession, Intent.OrderItem, this.responseGenerator.orderMutation(result));
  }

  // ---------------------------------------------------------------------
  // Shared helpers
  // ---------------------------------------------------------------------

  /** Records the agent's spoken response into history and returns the
   * uniform OrchestrationResult - every handler funnels through here. */
  private finalize(session: SessionState, intent: Intent, spokenText: string): OrchestrationResult {
    const updatedSession = this.stateManager.recordTurn(session.sessionId, "agent", spokenText, intent);
    return {
      sessionId: session.sessionId,
      intent,
      spokenText,
      session: updatedSession,
    };
  }

  private parseCategory(raw?: string): MenuCategory | undefined {
    if (!raw) return undefined;
    const match = Object.values(MenuCategory).find((c) => c.toLowerCase() === raw.toLowerCase());
    return match;
  }

  private requireSession(sessionId: string): SessionState {
    const session = this.stateManager.getSession(sessionId);
    if (!session) {
      throw new Error(`No session found for id: ${sessionId}`);
    }
    return session;
  }
}

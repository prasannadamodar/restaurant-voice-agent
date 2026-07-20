/**
 * state.test.ts
 *
 * Tests for StateManager: session creation, turn recording, order
 * updates, and last-referenced-item / pending-clarification tracking
 * that underpins contextual memory across turns.
 */

import { describe, it, expect, beforeEach } from "vitest";
import { StateManager } from "../src/agent/stateManager";
import { OrderService } from "../src/services/orderService";
import { ConversationService } from "../src/services/conversationService";
import { Intent } from "../src/types/conversation";
import { MenuCategory, MenuItem } from "../src/types/menu";

const sampleItem: MenuItem = {
  id: "mc-001",
  name: "Chicken Biryani",
  category: MenuCategory.MainCourse,
  description: "Spiced rice with chicken.",
  price: 340,
  availability: "available",
  stock: 12,
  spicy: true,
  vegan: false,
  recommended: true,
};

describe("StateManager", () => {
  let stateManager: StateManager;

  beforeEach(() => {
    stateManager = new StateManager(new OrderService(), new ConversationService());
  });

  it("creates a new session with an empty order and no history", () => {
    const session = stateManager.createSession();
    expect(session.sessionId).toBeTruthy();
    expect(session.order.items).toHaveLength(0);
    expect(session.history).toHaveLength(0);
    expect(session.lastReferencedItem).toBeNull();
    expect(session.pendingClarification).toBeNull();
  });

  it("records conversation turns in order with incrementing turnId", () => {
    const session = stateManager.createSession();
    stateManager.recordTurn(session.sessionId, "customer", "Hello", Intent.Greeting);
    const updated = stateManager.recordTurn(session.sessionId, "agent", "Welcome!", Intent.Greeting);

    expect(updated.history).toHaveLength(2);
    expect(updated.history[0].turnId).toBe(1);
    expect(updated.history[1].turnId).toBe(2);
    expect(updated.history[0].speaker).toBe("customer");
    expect(updated.history[1].speaker).toBe("agent");
  });

  it("persists order updates on the session", () => {
    const session = stateManager.createSession();
    const orderService = new OrderService();
    const newOrder = orderService.addItem(session.order, sampleItem, 2);

    const updated = stateManager.updateOrder(session.sessionId, newOrder);
    expect(updated.order.items).toHaveLength(1);
    expect(updated.order.total).toBe(680);

    // Confirm it's actually persisted, not just returned transiently.
    const refetched = stateManager.getSession(session.sessionId);
    expect(refetched?.order.total).toBe(680);
  });

  it("tracks the last referenced item for anaphora resolution", () => {
    const session = stateManager.createSession();
    const updated = stateManager.setLastReferencedItem(session.sessionId, sampleItem);
    expect(updated.lastReferencedItem?.id).toBe("mc-001");

    const cleared = stateManager.setLastReferencedItem(session.sessionId, null);
    expect(cleared.lastReferencedItem).toBeNull();
  });

  it("tracks and clears pending clarification state", () => {
    const session = stateManager.createSession();
    const withClarification = stateManager.setPendingClarification(session.sessionId, {
      reason: "ambiguous_item",
      prompt: "Which item did you mean?",
      candidates: [sampleItem],
    });
    expect(withClarification.pendingClarification?.reason).toBe("ambiguous_item");

    const cleared = stateManager.setPendingClarification(session.sessionId, null);
    expect(cleared.pendingClarification).toBeNull();
  });

  it("throws when accessing operations on a nonexistent session", () => {
    expect(() => stateManager.recordTurn("nonexistent-id", "customer", "hi")).toThrow();
  });

  it("keeps distinct sessions independent from one another", () => {
    const sessionA = stateManager.createSession();
    const sessionB = stateManager.createSession();

    stateManager.recordTurn(sessionA.sessionId, "customer", "Hello from A");

    const refetchedA = stateManager.getSession(sessionA.sessionId);
    const refetchedB = stateManager.getSession(sessionB.sessionId);

    expect(refetchedA?.history).toHaveLength(1);
    expect(refetchedB?.history).toHaveLength(0);
  });
});

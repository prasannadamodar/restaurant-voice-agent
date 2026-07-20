/**
 * intent.test.ts
 *
 * Tests for IntentRecognizer / MockLanguageModel: verifies correct
 * classification across all supported intents, entity extraction
 * (quantity, item name, dietary filter), and anaphora detection for
 * ambiguous statements like "make it two" or "remove that".
 */

import { describe, it, expect, beforeEach } from "vitest";
import { IntentRecognizer } from "../src/agent/intentRecognizer";
import { MockLanguageModel } from "../src/mock/llm";
import { Intent, SessionState } from "../src/types/conversation";
import { MenuCategory, MenuItem } from "../src/types/menu";

const sampleItem: MenuItem = {
  id: "st-001",
  name: "Paneer Tikka",
  category: MenuCategory.Starters,
  description: "Grilled cottage cheese.",
  price: 220,
  availability: "available",
  stock: 25,
  spicy: true,
  vegan: false,
  recommended: true,
};

function buildSession(lastReferencedItem: MenuItem | null = null): SessionState {
  return {
    sessionId: "test-session",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    order: { items: [], status: "empty" as any, total: 0 },
    history: [],
    lastReferencedItem,
    pendingClarification: null,
  };
}

describe("IntentRecognizer", () => {
  let recognizer: IntentRecognizer;

  beforeEach(() => {
    recognizer = new IntentRecognizer(new MockLanguageModel());
  });

  it("classifies a greeting", async () => {
    const result = await recognizer.recognize("Hi there!", buildSession());
    expect(result.intent).toBe(Intent.Greeting);
  });

  it("classifies a menu request", async () => {
    const result = await recognizer.recognize("What's on the menu?", buildSession());
    expect(result.intent).toBe(Intent.AskMenu);
  });

  it("classifies a recommendation request", async () => {
    const result = await recognizer.recognize("What do you recommend?", buildSession());
    expect(result.intent).toBe(Intent.Recommendation);
  });

  it("classifies an order item request and extracts the item name", async () => {
    const result = await recognizer.recognize("Add Paneer Tikka", buildSession());
    expect(result.intent).toBe(Intent.OrderItem);
    expect(result.entities.itemName).toContain("paneer tikka");
  });

  it("extracts quantity from digits and spelled-out numbers", async () => {
    const digitResult = await recognizer.recognize("Add 3 cokes", buildSession());
    expect(digitResult.entities.quantity).toBe(3);

    const wordResult = await recognizer.recognize("Add two cokes", buildSession());
    expect(wordResult.entities.quantity).toBe(2);
  });

  it("detects anaphoric references and falls back to context for item name", async () => {
    const session = buildSession(sampleItem);
    const result = await recognizer.recognize("Actually make it two", session);

    expect(result.intent).toBe(Intent.ModifyQuantity);
    expect(result.entities.isAnaphoric).toBe(true);
    expect(result.entities.itemName).toBe("Paneer Tikka");
    expect(result.entities.quantity).toBe(2);
  });

  it("classifies a removal request as anaphoric when using 'that'", async () => {
    const result = await recognizer.recognize("Remove that", buildSession(sampleItem));
    expect(result.intent).toBe(Intent.RemoveItem);
    expect(result.entities.isAnaphoric).toBe(true);
  });

  it("classifies availability checks", async () => {
    const result = await recognizer.recognize("Do you have Chicken Biryani?", buildSession());
    expect(result.intent).toBe(Intent.AvailabilityCheck);
  });

  it("classifies dietary menu questions distinctly from availability", async () => {
    const result = await recognizer.recognize("Do you have vegan food?", buildSession());
    expect(result.intent).toBe(Intent.MenuQuestion);
    expect(result.entities.dietaryFilter).toBe("vegan");
  });

  it("classifies order summary requests", async () => {
    const result = await recognizer.recognize("Show my order", buildSession());
    expect(result.intent).toBe(Intent.OrderSummary);
  });

  it("classifies checkout and cancel distinctly", async () => {
    const checkout = await recognizer.recognize("I'd like to checkout please", buildSession());
    expect(checkout.intent).toBe(Intent.Checkout);

    const cancel = await recognizer.recognize("Cancel my order", buildSession());
    expect(cancel.intent).toBe(Intent.CancelOrder);
  });

  it("classifies goodbye", async () => {
    const result = await recognizer.recognize("That's all, goodbye", buildSession());
    expect(result.intent).toBe(Intent.Goodbye);
  });

  it("falls back to Unknown intent with low confidence for gibberish", async () => {
    const result = await recognizer.recognize("purple elephant sunday", buildSession());
    expect(result.intent).toBe(Intent.Unknown);
    expect(recognizer.isConfident(result)).toBe(false);
  });
});

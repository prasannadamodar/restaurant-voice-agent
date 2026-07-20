/**
 * responseGenerator.ts
 *
 * Converts structured orchestration outcomes (tool results, intents,
 * clarification requests) into natural-language responses for TTS. This
 * is the ONLY place user-facing strings are assembled, which keeps the
 * "grounding" guarantee auditable: every fact-bearing sentence here
 * originates from a typed tool result, never from free-form generation.
 */

import { MenuItem } from "../types/menu";
import { Order } from "../types/order";
import { formatPrice } from "../utils/helpers";
import { CheckAvailabilityResult } from "../tools/checkAvailability";
import { OrderSummaryResult } from "../tools/getOrderSummary";
import { RecommendItemsResult } from "../tools/recommendItems";
import { OrderMutationResult } from "../types/order";
import { PendingClarification } from "../types/conversation";

export class ResponseGenerator {
  greeting(): string {
    return "Welcome! I'm your restaurant steward. I can tell you about our menu, make recommendations, or take your order - what can I get started for you?";
  }

  goodbye(order: Order): string {
    if (order.items.length > 0 && order.status !== "completed") {
      return "Thanks for stopping by! Just a heads up, you still have items in your cart that weren't checked out. Have a great day!";
    }
    return "Thank you for dining with us. Have a wonderful day!";
  }

  menuOverview(items: MenuItem[]): string {
    const byCategory = new Map<string, MenuItem[]>();
    for (const item of items) {
      const list = byCategory.get(item.category) ?? [];
      list.push(item);
      byCategory.set(item.category, list);
    }

    const parts: string[] = [];
    for (const [category, categoryItems] of byCategory) {
      const names = categoryItems.map((i) => i.name).join(", ");
      parts.push(`${category}: ${names}`);
    }
    return `Here's what we have. ${parts.join(". ")}.`;
  }

  menuQuestionDietary(items: MenuItem[], filter: "vegan" | "spicy"): string {
    if (items.length === 0) {
      return `I'm sorry, we don't currently have any ${filter} items available.`;
    }
    const names = items.map((i) => i.name).join(", ");
    return `Here are our ${filter} options: ${names}.`;
  }

  recommendation(result: RecommendItemsResult): string {
    if (result.items.length === 0) {
      return "I don't have any specific recommendations matching that right now, but I'd be happy to walk you through our full menu.";
    }
    const descriptions = result.items
      .map((item) => `${item.name} (${formatPrice(item.price)}) - ${item.description}`)
      .join("; ");
    return `I'd recommend: ${descriptions}.`;
  }

  availability(result: CheckAvailabilityResult, requestedName: string): string {
    if (!result.found || !result.item) {
      return `I couldn't find "${requestedName}" on our menu. Would you like me to suggest something similar?`;
    }

    if (!result.isAvailable) {
      const altText = result.alternatives.length > 0
        ? ` We do have ${result.alternatives.map((a) => a.name).join(", ")} available instead.`
        : "";
      return `Unfortunately, ${result.item.name} is currently unavailable.${altText}`;
    }

    const lowStockNote = result.isLowStock ? " We only have a few left, so I'd recommend ordering soon." : "";
    return `Yes, ${result.item.name} is available for ${formatPrice(result.item.price)}.${lowStockNote}`;
  }

  orderMutation(result: OrderMutationResult): string {
    return result.message;
  }

  orderSummary(summary: OrderSummaryResult): string {
    if (summary.isEmpty) {
      return "Your order is currently empty. Would you like to hear some recommendations?";
    }
    const lines = summary.lines
      .map((line) => `${line.quantity} x ${line.name} (${formatPrice(line.lineTotal)})`)
      .join(", ");
    return `Here's your order so far: ${lines}. Total: ${summary.formattedTotal}.`;
  }

  orderCancelled(): string {
    return "I've cancelled your order. Let me know if you'd like to start a new one.";
  }

  checkout(summary: OrderSummaryResult): string {
    if (summary.isEmpty) {
      return "Your order is empty, so there's nothing to check out yet. Would you like a recommendation to get started?";
    }
    const lines = summary.lines
      .map((line) => `${line.quantity} x ${line.name}`)
      .join(", ");
    return `Great, confirming your order: ${lines}. Your total comes to ${summary.formattedTotal}. It'll be right out!`;
  }

  clarification(pending: PendingClarification): string {
    if (pending.candidates && pending.candidates.length > 0) {
      const options = pending.candidates.map((c) => c.name).join(", ");
      return `${pending.prompt} Did you mean one of these: ${options}?`;
    }
    return pending.prompt;
  }

  unknown(): string {
    return "I'm sorry, I didn't quite catch that. Could you rephrase, or let me know if you'd like to hear the menu or a recommendation?";
  }

  itemNotFound(query: string): string {
    return `I couldn't find "${query}" on our menu. Would you like me to recommend something similar instead?`;
  }

  noActiveReference(): string {
    return "I'm not sure which item you mean - could you tell me the item name?";
  }

  negativeQuantityError(): string {
    return "I can't set a negative quantity. Would you like me to remove the item instead?";
  }

  emptyOrderError(): string {
    return "Your order is currently empty, so there's nothing to modify yet.";
  }
}

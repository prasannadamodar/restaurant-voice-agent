/**
 * orderService.ts
 *
 * Encapsulates the business rules for mutating an Order aggregate:
 * adding items, changing quantities, removing items, and recomputing
 * totals. Tools (addToOrder, modifyOrder, etc.) delegate to this service
 * rather than mutating Order objects directly, keeping order arithmetic
 * and invariants in one tested place.
 */

import { MenuItem } from "../types/menu";
import { Order, OrderLineItem, OrderStatus } from "../types/order";
import { clampQuantity } from "../utils/helpers";
import { MAX_ITEM_QUANTITY } from "../utils/constants";

export class OrderService {
  /** Creates a fresh, empty order - used when a new session starts or
   * after a cancellation. */
  createEmptyOrder(): Order {
    return { items: [], status: OrderStatus.Empty, total: 0 };
  }

  /**
   * Adds a quantity of a menu item to the order. If the item already
   * exists as a line, quantities are merged rather than creating a
   * duplicate line (mirrors real POS behavior).
   */
  addItem(order: Order, menuItem: MenuItem, quantity: number): Order {
    const safeQuantity = clampQuantity(quantity, 1, MAX_ITEM_QUANTITY);
    const existingIndex = order.items.findIndex((line) => line.menuItemId === menuItem.id);

    const items = [...order.items];
    if (existingIndex >= 0) {
      const existing = items[existingIndex];
      const newQuantity = clampQuantity(existing.quantity + safeQuantity, 1, MAX_ITEM_QUANTITY);
      items[existingIndex] = {
        ...existing,
        quantity: newQuantity,
        lineTotal: newQuantity * existing.unitPrice,
      };
    } else {
      items.push({
        menuItemId: menuItem.id,
        name: menuItem.name,
        unitPrice: menuItem.price,
        quantity: safeQuantity,
        lineTotal: safeQuantity * menuItem.price,
      });
    }

    return this.recompute({ ...order, items, status: OrderStatus.InProgress });
  }

  /**
   * Sets a line item's quantity to an absolute value (used for "make it
   * two" style corrections rather than incremental adds). A quantity of
   * 0 or below removes the line entirely.
   */
  setQuantity(order: Order, menuItemId: string, quantity: number): Order {
    if (quantity <= 0) {
      return this.removeItem(order, menuItemId);
    }
    const safeQuantity = clampQuantity(quantity, 1, MAX_ITEM_QUANTITY);
    const items = order.items.map((line) =>
      line.menuItemId === menuItemId
        ? { ...line, quantity: safeQuantity, lineTotal: safeQuantity * line.unitPrice }
        : line
    );
    return this.recompute({ ...order, items });
  }

  /** Removes a line item entirely from the order. */
  removeItem(order: Order, menuItemId: string): Order {
    const items = order.items.filter((line) => line.menuItemId !== menuItemId);
    const status = items.length === 0 ? OrderStatus.Empty : order.status;
    return this.recompute({ ...order, items, status });
  }

  /** Clears the entire order (cancel order flow). */
  cancel(_order: Order): Order {
    return { ...this.createEmptyOrder(), status: OrderStatus.Cancelled };
  }

  /** Marks the order as completed (checkout flow). */
  complete(order: Order): Order {
    return { ...order, status: OrderStatus.Completed };
  }

  /** Finds a line item by menu item id. */
  findLine(order: Order, menuItemId: string): OrderLineItem | undefined {
    return order.items.find((line) => line.menuItemId === menuItemId);
  }

  /** Recomputes the running total from scratch to avoid drift bugs -
   * total is always a pure function of the line items, never
   * independently mutated. */
  private recompute(order: Order): Order {
    const total = order.items.reduce((sum, line) => sum + line.lineTotal, 0);
    return { ...order, total };
  }
}

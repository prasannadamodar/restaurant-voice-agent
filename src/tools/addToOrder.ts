/**
 * addToOrder.ts
 *
 * Tool: addToOrder()
 *
 * Adds a menu item (with quantity) to the current order. Enforces that
 * unavailable items cannot be added, and delegates all arithmetic to
 * OrderService so quantity-merging and total computation stay consistent
 * across every tool that touches the order.
 */

import { MenuService } from "../services/menuService";
import { OrderService } from "../services/orderService";
import { Order, OrderMutationResult } from "../types/order";
import { DEFAULT_ORDER_QUANTITY } from "../utils/constants";

export interface AddToOrderInput {
  itemId: string;
  quantity?: number;
}

export class AddToOrderTool {
  constructor(
    private readonly menuService: MenuService,
    private readonly orderService: OrderService
  ) {}

  execute(order: Order, input: AddToOrderInput): OrderMutationResult {
    const menuItem = this.menuService.getById(input.itemId);

    if (!menuItem) {
      return {
        success: false,
        message: "I couldn't find that item on our menu.",
        order,
      };
    }

    if (menuItem.availability !== "available" || menuItem.stock <= 0) {
      const alternatives = this.menuService.getAlternativesInCategory(menuItem);
      const altText = alternatives.length > 0
        ? ` We do have ${alternatives.map((a) => a.name).join(", ")} available in the same category.`
        : "";
      return {
        success: false,
        message: `Sorry, ${menuItem.name} is currently unavailable.${altText}`,
        order,
        affectedItem: menuItem,
      };
    }

    const quantity = input.quantity ?? DEFAULT_ORDER_QUANTITY;
    const updatedOrder = this.orderService.addItem(order, menuItem, quantity);

    return {
      success: true,
      message: `Added ${quantity} x ${menuItem.name} to your order.`,
      order: updatedOrder,
      affectedItem: menuItem,
    };
  }
}

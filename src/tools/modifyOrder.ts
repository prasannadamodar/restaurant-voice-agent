/**
 * modifyOrder.ts
 *
 * Tool: modifyOrder()
 *
 * Handles two related mutation types against an existing order line:
 *  - quantity changes ("make it two", "add one more")
 *  - removals ("remove that", "take off the biryani")
 *
 * Both are grouped in one tool because they share the same resolution
 * step (finding the target line item, often via anaphora) and because a
 * "set quantity to 0" is semantically a removal - keeping that logic in
 * one place avoids divergent behavior between two separate tools.
 */

import { MenuService } from "../services/menuService";
import { OrderService } from "../services/orderService";
import { Order, OrderMutationResult } from "../types/order";

export type ModifyOrderAction = "set_quantity" | "remove";

export interface ModifyOrderInput {
  itemId: string;
  action: ModifyOrderAction;
  /** Required when action is "set_quantity". */
  quantity?: number;
}

export class ModifyOrderTool {
  constructor(
    private readonly menuService: MenuService,
    private readonly orderService: OrderService
  ) {}

  execute(order: Order, input: ModifyOrderInput): OrderMutationResult {
    const existingLine = this.orderService.findLine(order, input.itemId);
    const menuItem = this.menuService.getById(input.itemId);

    if (!existingLine) {
      return {
        success: false,
        message: menuItem
          ? `${menuItem.name} isn't currently in your order.`
          : "That item isn't currently in your order.",
        order,
        affectedItem: menuItem,
      };
    }

    if (input.action === "remove") {
      const updatedOrder = this.orderService.removeItem(order, input.itemId);
      return {
        success: true,
        message: `Removed ${existingLine.name} from your order.`,
        order: updatedOrder,
        affectedItem: menuItem,
      };
    }

    // set_quantity
    if (input.quantity === undefined) {
      return {
        success: false,
        message: "I didn't catch the quantity you'd like - could you repeat that?",
        order,
        affectedItem: menuItem,
      };
    }

    if (input.quantity <= 0) {
      const updatedOrder = this.orderService.removeItem(order, input.itemId);
      return {
        success: true,
        message: `Removed ${existingLine.name} from your order.`,
        order: updatedOrder,
        affectedItem: menuItem,
      };
    }

    const updatedOrder = this.orderService.setQuantity(order, input.itemId, input.quantity);
    return {
      success: true,
      message: `Updated ${existingLine.name} to ${input.quantity}.`,
      order: updatedOrder,
      affectedItem: menuItem,
    };
  }
}

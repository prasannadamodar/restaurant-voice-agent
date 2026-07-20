/**
 * getOrderSummary.ts
 *
 * Tool: getOrderSummary()
 *
 * Produces a read-only snapshot of the current order for display or
 * checkout confirmation. Never mutates state - purely a projection over
 * the Order aggregate.
 */

import { Order, OrderLineItem } from "../types/order";
import { formatPrice } from "../utils/helpers";

export interface OrderSummaryResult {
  isEmpty: boolean;
  lines: OrderLineItem[];
  total: number;
  formattedTotal: string;
}

export class GetOrderSummaryTool {
  execute(order: Order): OrderSummaryResult {
    return {
      isEmpty: order.items.length === 0,
      lines: order.items,
      total: order.total,
      formattedTotal: formatPrice(order.total),
    };
  }
}

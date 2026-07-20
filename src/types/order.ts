/**
 * order.ts
 *
 * Types describing an in-progress customer order and its line items.
 * These types are intentionally decoupled from MenuItem: an OrderLineItem
 * stores a snapshot of the price at the time of ordering, which is how
 * real-world POS systems behave (menu prices can change independently of
 * an order already in progress).
 */

import { MenuItem } from "./menu";

/** A single line in the customer's order. */
export interface OrderLineItem {
  /** References MenuItem.id - never duplicated, tools must merge
   * quantities for the same menuItemId rather than creating duplicate
   * lines. */
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  /** quantity * unitPrice, kept denormalized for fast summary rendering
   * and to make tests easier to assert against. */
  lineTotal: number;
}

/** Possible lifecycle states of an order within a single session. */
export enum OrderStatus {
  Empty = "empty",
  InProgress = "in_progress",
  AwaitingConfirmation = "awaiting_confirmation",
  Completed = "completed",
  Cancelled = "cancelled",
}

/** The mutable order aggregate tracked by StateManager for a session. */
export interface Order {
  items: OrderLineItem[];
  status: OrderStatus;
  /** Sum of all lineTotal values. Recomputed on every mutation rather
   * than trusted as an independently-updated running total, to avoid
   * drift bugs. */
  total: number;
}

/** Result shape returned by tools that mutate the order, so the
 * orchestrator can react to success/failure uniformly. */
export interface OrderMutationResult {
  success: boolean;
  message: string;
  order: Order;
  /** The specific item affected, if applicable - lets the response
   * generator refer back to "that" in follow-up turns. */
  affectedItem?: MenuItem;
}

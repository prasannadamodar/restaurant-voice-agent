/**
 * modifyOrder.test.ts
 *
 * Tests for ModifyOrderTool and the underlying OrderService quantity
 * arithmetic: setting quantities, removing items, handling zero/negative
 * quantities, and quantity merging on repeated adds.
 */

import { describe, it, expect, beforeEach } from "vitest";
import { ModifyOrderTool } from "../src/tools/modifyOrder";
import { AddToOrderTool } from "../src/tools/addToOrder";
import { MenuService } from "../src/services/menuService";
import { OrderService } from "../src/services/orderService";
import { MenuCategory, MenuItem } from "../src/types/menu";
import { Order } from "../src/types/order";

function buildMenu(): MenuItem[] {
  return [
    {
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
    },
    {
      id: "bv-001",
      name: "Coke",
      category: MenuCategory.Beverages,
      description: "Chilled cola.",
      price: 60,
      availability: "available",
      stock: 100,
      spicy: false,
      vegan: true,
      recommended: false,
    },
  ];
}

describe("ModifyOrderTool", () => {
  let menuService: MenuService;
  let orderService: OrderService;
  let addTool: AddToOrderTool;
  let modifyTool: ModifyOrderTool;
  let order: Order;

  beforeEach(() => {
    menuService = new MenuService(buildMenu());
    orderService = new OrderService();
    addTool = new AddToOrderTool(menuService, orderService);
    modifyTool = new ModifyOrderTool(menuService, orderService);
    order = orderService.createEmptyOrder();
  });

  it("sets an absolute quantity for an existing line item", () => {
    const afterAdd = addTool.execute(order, { itemId: "mc-001", quantity: 1 });
    const result = modifyTool.execute(afterAdd.order, { itemId: "mc-001", action: "set_quantity", quantity: 3 });

    expect(result.success).toBe(true);
    const line = result.order.items.find((i) => i.menuItemId === "mc-001");
    expect(line?.quantity).toBe(3);
    expect(line?.lineTotal).toBe(1020);
    expect(result.order.total).toBe(1020);
  });

  it("removes the line item entirely when action is remove", () => {
    const afterAdd = addTool.execute(order, { itemId: "mc-001", quantity: 2 });
    const result = modifyTool.execute(afterAdd.order, { itemId: "mc-001", action: "remove" });

    expect(result.success).toBe(true);
    expect(result.order.items).toHaveLength(0);
    expect(result.order.total).toBe(0);
  });

  it("treats setting quantity to zero as a removal", () => {
    const afterAdd = addTool.execute(order, { itemId: "mc-001", quantity: 2 });
    const result = modifyTool.execute(afterAdd.order, { itemId: "mc-001", action: "set_quantity", quantity: 0 });

    expect(result.order.items).toHaveLength(0);
  });

  it("fails gracefully when modifying an item not in the order", () => {
    const result = modifyTool.execute(order, { itemId: "mc-001", action: "remove" });
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/isn't currently in your order/i);
  });

  it("merges quantities when the same item is added twice", () => {
    const first = addTool.execute(order, { itemId: "bv-001", quantity: 1 });
    const second = addTool.execute(first.order, { itemId: "bv-001", quantity: 2 });

    expect(second.order.items).toHaveLength(1);
    expect(second.order.items[0].quantity).toBe(3);
    expect(second.order.items[0].lineTotal).toBe(180);
  });

  it("requires a quantity value when action is set_quantity", () => {
    const afterAdd = addTool.execute(order, { itemId: "mc-001", quantity: 1 });
    const result = modifyTool.execute(afterAdd.order, { itemId: "mc-001", action: "set_quantity" });

    expect(result.success).toBe(false);
    expect(result.message).toMatch(/didn't catch the quantity/i);
  });
});

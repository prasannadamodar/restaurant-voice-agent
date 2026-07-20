/**
 * availability.test.ts
 *
 * Tests for CheckAvailabilityTool, covering: available items, explicitly
 * unavailable items (with alternative suggestions), low-stock warnings,
 * and unknown items that don't exist on the menu at all.
 */

import { describe, it, expect, beforeEach } from "vitest";
import { CheckAvailabilityTool } from "../src/tools/checkAvailability";
import { MenuService } from "../src/services/menuService";
import { MenuCategory, MenuItem } from "../src/types/menu";

function buildMenu(): MenuItem[] {
  return [
    {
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
    },
    {
      id: "st-002",
      name: "Hara Bhara Kebab",
      category: MenuCategory.Starters,
      description: "Spinach patties.",
      price: 190,
      availability: "unavailable",
      stock: 0,
      spicy: false,
      vegan: true,
      recommended: false,
    },
    {
      id: "mc-005",
      name: "Paneer Butter Masala",
      category: MenuCategory.MainCourse,
      description: "Rich tomato curry.",
      price: 280,
      availability: "available",
      stock: 3,
      spicy: false,
      vegan: false,
      recommended: true,
    },
  ];
}

describe("CheckAvailabilityTool", () => {
  let tool: CheckAvailabilityTool;

  beforeEach(() => {
    const menuService = new MenuService(buildMenu());
    tool = new CheckAvailabilityTool(menuService);
  });

  it("reports an available item as available with no alternatives", () => {
    const result = tool.execute({ itemName: "Paneer Tikka" });
    expect(result.found).toBe(true);
    expect(result.isAvailable).toBe(true);
    expect(result.item?.name).toBe("Paneer Tikka");
    expect(result.alternatives).toHaveLength(0);
  });

  it("reports an unavailable item and suggests alternatives in the same category", () => {
    const result = tool.execute({ itemName: "Hara Bhara Kebab" });
    expect(result.found).toBe(true);
    expect(result.isAvailable).toBe(false);
    expect(result.alternatives.map((a) => a.name)).toContain("Paneer Tikka");
  });

  it("flags low stock items as low stock but still available", () => {
    const result = tool.execute({ itemName: "Paneer Butter Masala" });
    expect(result.isAvailable).toBe(true);
    expect(result.isLowStock).toBe(true);
  });

  it("returns found=false for an item that does not exist on the menu", () => {
    const result = tool.execute({ itemName: "Unicorn Steak" });
    expect(result.found).toBe(false);
    expect(result.isAvailable).toBe(false);
  });

  it("resolves case-insensitive and whitespace-tolerant queries", () => {
    const result = tool.execute({ itemName: "  paneer tikka  " });
    expect(result.found).toBe(true);
    expect(result.item?.id).toBe("st-001");
  });
});

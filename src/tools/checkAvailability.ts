/**
 * checkAvailability.ts
 *
 * Tool: checkAvailability()
 *
 * Answers "do you have X?" / "is X available?" style questions, grounded
 * entirely in MenuService (i.e. menu.json). Never fabricates a status -
 * if the item can't be found at all, that is reported distinctly from
 * "found but unavailable".
 */

import { MenuItem } from "../types/menu";
import { MenuService } from "../services/menuService";
import { LOW_STOCK_THRESHOLD } from "../utils/constants";

export interface CheckAvailabilityInput {
  itemName: string;
}

export interface CheckAvailabilityResult {
  found: boolean;
  item?: MenuItem;
  isAvailable: boolean;
  isLowStock: boolean;
  alternatives: MenuItem[];
}

export class CheckAvailabilityTool {
  constructor(private readonly menuService: MenuService) {}

  execute(input: CheckAvailabilityInput): CheckAvailabilityResult {
    const matches = this.menuService.search(input.itemName);

    if (matches.length === 0) {
      return { found: false, isAvailable: false, isLowStock: false, alternatives: [] };
    }

    const item = matches[0].item;
    const isAvailable = item.availability === "available" && item.stock > 0;
    const isLowStock = isAvailable && item.stock <= LOW_STOCK_THRESHOLD;
    const alternatives = isAvailable ? [] : this.menuService.getAlternativesInCategory(item);

    return { found: true, item, isAvailable, isLowStock, alternatives };
  }
}

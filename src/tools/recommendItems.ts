/**
 * recommendItems.ts
 *
 * Tool: recommendItems()
 *
 * Returns grounded recommendations from MenuService, optionally filtered
 * by dietary preference (vegan/spicy) or category. Recommendations are
 * never invented - they are always a subset of items flagged
 * `recommended: true` (or, if a dietary filter is given without enough
 * recommended matches, the best available items satisfying that filter).
 */

import { MenuCategory, MenuItem } from "../types/menu";
import { MenuService } from "../services/menuService";

export interface RecommendItemsInput {
  dietaryFilter?: "vegan" | "spicy";
  category?: MenuCategory;
  limit?: number;
}

export interface RecommendItemsResult {
  items: MenuItem[];
}

const DEFAULT_LIMIT = 3;

export class RecommendItemsTool {
  constructor(private readonly menuService: MenuService) {}

  execute(input: RecommendItemsInput = {}): RecommendItemsResult {
    const limit = input.limit ?? DEFAULT_LIMIT;
    let pool: MenuItem[];

    if (input.dietaryFilter) {
      pool = this.menuService.getByDietaryFilter(input.dietaryFilter);
    } else {
      pool = this.menuService.getRecommended();
    }

    if (input.category) {
      pool = pool.filter((item) => item.category === input.category);
    }

    // Prefer recommended items first within the pool, then fill with
    // other available items if we don't have enough.
    const sorted = [...pool].sort((a, b) => Number(b.recommended) - Number(a.recommended));

    return { items: sorted.slice(0, limit) };
  }
}

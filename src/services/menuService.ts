/**
 * menuService.ts
 *
 * The single authoritative access point for menu data. This is the layer
 * that guarantees "grounding": every price, description, and availability
 * fact the agent ever states must flow through this service, which reads
 * exclusively from data/menu.json. No other module should read menu.json
 * directly.
 */

import * as fs from "fs";
import * as path from "path";
import { MenuCategory, MenuIndex, MenuItem } from "../types/menu";
import { similarityScore, normalize } from "../utils/helpers";
import { MENU_DATA_PATH } from "../utils/constants";
import { rootLogger } from "../utils/logger";

const logger = rootLogger.child("MenuService");

export class MenuService {
  private readonly items: MenuItem[];
  private readonly index: MenuIndex;

  constructor(menuItems?: MenuItem[]) {
    this.items = menuItems ?? this.loadMenuFromDisk();
    this.index = new Map(this.items.map((item) => [item.id, item]));
    logger.debug("Menu loaded", { count: this.items.length });
  }

  /** Reads and parses menu.json from disk. Isolated into its own method
   * so tests can instead inject an in-memory menu via the constructor. */
  private loadMenuFromDisk(): MenuItem[] {
    const fullPath = path.resolve(process.cwd(), MENU_DATA_PATH);
    const raw = fs.readFileSync(fullPath, "utf-8");
    return JSON.parse(raw) as MenuItem[];
  }

  /** Returns the full menu, optionally filtered by category. */
  getAll(category?: MenuCategory): MenuItem[] {
    if (!category) return [...this.items];
    return this.items.filter((item) => item.category === category);
  }

  getById(id: string): MenuItem | undefined {
    return this.index.get(id);
  }

  /**
   * Finds the best-matching menu item(s) for a free-text name, using
   * exact match first, then substring match, then fuzzy token-overlap
   * similarity. Returns matches sorted by descending confidence so
   * callers (e.g. findMenuItem tool) can decide whether to auto-select
   * the top match or ask for clarification among near-ties.
   */
  search(query: string): Array<{ item: MenuItem; score: number }> {
    const normalizedQuery = normalize(query);
    if (!normalizedQuery) return [];

    const exact = this.items.find((item) => normalize(item.name) === normalizedQuery);
    if (exact) return [{ item: exact, score: 1 }];

    const substringMatches = this.items
      .filter((item) => normalize(item.name).includes(normalizedQuery) || normalizedQuery.includes(normalize(item.name)))
      .map((item) => ({ item, score: 0.9 }));

    if (substringMatches.length > 0) {
      return substringMatches.sort((a, b) => b.score - a.score);
    }

    const fuzzyMatches = this.items
      .map((item) => ({ item, score: similarityScore(normalizedQuery, item.name) }))
      .filter((result) => result.score > 0.3)
      .sort((a, b) => b.score - a.score);

    return fuzzyMatches;
  }

  /** Returns items matching a dietary filter, restricted to available
   * items only (unavailable items are never recommended). */
  getByDietaryFilter(filter: "vegan" | "spicy"): MenuItem[] {
    return this.items.filter((item) => item.availability === "available" && item[filter]);
  }

  /** Returns the recommended, available items - backs the
   * recommendItems tool's default (no-filter) behavior. */
  getRecommended(): MenuItem[] {
    return this.items.filter((item) => item.recommended && item.availability === "available");
  }

  /** Returns available alternatives within the same category as the
   * given item, excluding the item itself - used when an item is
   * unavailable and the agent needs to proactively suggest substitutes. */
  getAlternativesInCategory(item: MenuItem, limit = 3): MenuItem[] {
    return this.items
      .filter((candidate) => candidate.category === item.category && candidate.id !== item.id && candidate.availability === "available")
      .slice(0, limit);
  }
}

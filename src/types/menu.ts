/**
 * menu.ts
 *
 * Core domain types for menu data. These types mirror the shape of
 * data/menu.json exactly, so the JSON file is the single source of truth
 * for grounding - the agent is never allowed to fabricate a menu item,
 * price, or availability status that isn't represented here.
 */

/** The four supported menu categories. Using an enum (rather than raw
 * strings scattered through the codebase) gives us compile-time safety
 * when filtering or grouping menu items. */
export enum MenuCategory {
  Starters = "Starters",
  MainCourse = "Main Course",
  Beverages = "Beverages",
  Desserts = "Desserts",
}

/** Availability is modeled explicitly rather than as a boolean so we can
 * later extend it (e.g. "seasonal", "sold-out-today") without a breaking
 * change to every consumer of this type. */
export type AvailabilityStatus = "available" | "unavailable";

/**
 * A single menu item as stored in data/menu.json.
 * This is the canonical, immutable representation of a dish/drink.
 */
export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategory;
  description: string;
  price: number;
  availability: AvailabilityStatus;
  /** Remaining stock. Used to simulate limited-availability items
   * (e.g. an item can be "available" but have very low stock, which the
   * agent can proactively flag to the customer). */
  stock: number;
  spicy: boolean;
  vegan: boolean;
  /** Whether the restaurant would proactively recommend this item.
   * Backs the `recommendItems` tool. */
  recommended: boolean;
}

/** Narrow, read-only view of the full menu, keyed by id for O(1) lookups.
 * Built once by MenuService from menu.json. */
export type MenuIndex = ReadonlyMap<string, MenuItem>;

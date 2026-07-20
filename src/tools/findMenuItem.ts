/**
 * findMenuItem.ts
 *
 * Tool: findMenuItem()
 *
 * Resolves a free-text item name (as extracted from the transcript) into
 * a concrete MenuItem, or a set of ambiguous candidates. This is the
 * grounding bridge between "reasoning" (what the customer said) and
 * "data" (what's actually on the menu) - every other tool that needs to
 * resolve an item name uses this one rather than querying MenuService
 * directly, so ambiguity handling stays consistent everywhere.
 */

import { MenuItem } from "../types/menu";
import { MenuService } from "../services/menuService";

export interface FindMenuItemInput {
  query: string;
}

export interface FindMenuItemResult {
  /** True only when a single, sufficiently confident match was found. */
  resolved: boolean;
  item?: MenuItem;
  /** Populated when multiple plausible matches exist and the orchestrator
   * should ask the customer to disambiguate. */
  candidates: MenuItem[];
}

/** Above this score, we treat a single top match as confidently resolved
 * without asking for clarification. */
const AUTO_RESOLVE_THRESHOLD = 0.6;

export class FindMenuItemTool {
  constructor(private readonly menuService: MenuService) {}

  execute(input: FindMenuItemInput): FindMenuItemResult {
    const matches = this.menuService.search(input.query);

    if (matches.length === 0) {
      return { resolved: false, candidates: [] };
    }

    const [top, second] = matches;

    // If the top match is confident and clearly ahead of the runner-up,
    // resolve automatically.
    const isClearWinner = !second || top.score - second.score >= 0.15;
    if (top.score >= AUTO_RESOLVE_THRESHOLD && isClearWinner) {
      return { resolved: true, item: top.item, candidates: [] };
    }

    // Otherwise, surface the near-tied candidates for clarification.
    const candidates = matches
      .filter((m) => m.score >= 0.3)
      .slice(0, 4)
      .map((m) => m.item);

    return { resolved: false, candidates };
  }
}

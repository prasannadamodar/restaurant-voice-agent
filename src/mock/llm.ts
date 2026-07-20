/**
 * llm.ts (Mock LLM)
 *
 * This module simulates the reasoning capabilities that a real LLM (e.g.
 * GPT-4, Claude) would provide: intent classification, entity extraction,
 * and lightweight response planning. It is deliberately rule-based and
 * deterministic so the rest of the system (orchestrator, intent
 * recognizer) can be developed and tested without any network dependency
 * or API key.
 *
 * IMPORTANT DESIGN NOTE:
 * This layer is isolated behind the LanguageModel interface specifically
 * so it can be swapped for a real provider later. A production migration
 * would mean writing a new class (e.g. OpenAILanguageModel) that
 * implements the same interface, calling out to a real chat completion
 * endpoint with a structured-output (JSON mode) prompt, and changing a
 * single wiring line in main.ts/orchestrator.ts. Nothing else changes.
 */

import { ExtractedEntities, Intent } from "../types/conversation";
import {
  ANAPHORA_KEYWORDS,
  CORRECTION_KEYWORDS,
} from "../utils/constants";
import { normalize, parseQuantityFromText } from "../utils/helpers";

/** Abstraction any LLM backend (mock or real) must implement. Kept small
 * and focused: a single method that turns raw text + optional context
 * hint into a structured reasoning result. */
export interface LanguageModel {
  interpret(transcript: string, contextHint?: string): Promise<LLMInterpretation>;
}

/** Structured output the orchestrator consumes - analogous to what a
 * real LLM would return via function-calling / JSON mode. */
export interface LLMInterpretation {
  intent: Intent;
  entities: ExtractedEntities;
  confidence: number;
}

/** Ordered list of (pattern, intent) rules. Order matters - more specific
 * patterns are checked before more general ones. This is the mock
 * equivalent of few-shot examples in a real LLM prompt. */
type IntentRule = { pattern: RegExp; intent: Intent; confidence: number };

const INTENT_RULES: IntentRule[] = [
  { pattern: /\b(hi|hello|hey|good (morning|evening|afternoon))\b/, intent: Intent.Greeting, confidence: 0.95 },
  { pattern: /\b(bye|goodbye|that'?s all|no thanks|thank you.*bye|see you)\b/, intent: Intent.Goodbye, confidence: 0.9 },
  { pattern: /\b(checkout|pay|place (the |my )?order|confirm order|finalize)\b/, intent: Intent.Checkout, confidence: 0.9 },
  { pattern: /\b(cancel (my |the )?order|start over|clear (my |the )?order|scratch that whole order)\b/, intent: Intent.CancelOrder, confidence: 0.9 },
  { pattern: /\b(show|what'?s in|view|see) (my |the )?(order|cart|bill)\b/, intent: Intent.OrderSummary, confidence: 0.9 },
  { pattern: /\b(order summary|my total|how much (do i owe|is my order))\b/, intent: Intent.OrderSummary, confidence: 0.85 },
  { pattern: /\b(remove|take (that|it) off|delete)\b/, intent: Intent.RemoveItem, confidence: 0.85 },
  { pattern: /\b(make it|change (it |that )?to|actually.*(one|two|three|four|five|\d+)|one more|another one|add one more)\b/, intent: Intent.ModifyQuantity, confidence: 0.8 },
  { pattern: /\b(do you have|got any).*\b(vegan|vegetarian|spicy|gluten)\b/, intent: Intent.MenuQuestion, confidence: 0.85 },
  { pattern: /\b(do you have|is .* available|available\??$|in stock|got any)\b/, intent: Intent.AvailabilityCheck, confidence: 0.82 },
  { pattern: /\b(recommend|suggest|what'?s good|what do you suggest|popular|best seller)\b/, intent: Intent.Recommendation, confidence: 0.88 },
  { pattern: /\b(vegan|vegetarian|spicy|gluten|dietary|allergen)\b/, intent: Intent.MenuQuestion, confidence: 0.78 },
  { pattern: /\b(what.*(on the )?menu|show (me the )?menu|what do you (have|serve)|menu please)\b/, intent: Intent.AskMenu, confidence: 0.88 },
  { pattern: /\b(add|order|i'?ll have|i want|give me|can i get|get me)\b/, intent: Intent.OrderItem, confidence: 0.8 },
];

/** Simple dietary keyword -> filter mapping. */
const DIETARY_PATTERNS: Array<{ pattern: RegExp; filter: "vegan" | "spicy" }> = [
  { pattern: /\bvegan\b/, filter: "vegan" },
  { pattern: /\bspicy\b/, filter: "spicy" },
];

export class MockLanguageModel implements LanguageModel {
  /**
   * Interprets a raw transcript into a structured intent + entities.
   *
   * @param transcript The customer's utterance (already "transcribed" by
   *   the mock STT layer).
   * @param contextHint Optional hint from ContextManager (e.g. the name
   *   of the last-referenced item) used to disambiguate anaphoric
   *   references like "add one more" or "remove that".
   */
  async interpret(transcript: string, contextHint?: string): Promise<LLMInterpretation> {
    const text = normalize(transcript);

    const intent = this.classifyIntent(text);
    const entities = this.extractEntities(text, contextHint);
    const confidence = this.resolveConfidence(text, intent);

    return { intent, entities, confidence };
  }

  /** Walks the ordered rule list and returns the first match, defaulting
   * to Unknown. This mirrors how a real LLM prompt would be structured
   * with prioritized few-shot examples for overlapping phrasing. */
  private classifyIntent(text: string): Intent {
    for (const rule of INTENT_RULES) {
      if (rule.pattern.test(text)) {
        return rule.intent;
      }
    }
    return Intent.Unknown;
  }

  /** Extracts quantity, item name, dietary filter, and anaphora signal
   * from the normalized text. This is a simplified stand-in for what a
   * real LLM's structured entity-extraction call would return. */
  private extractEntities(text: string, contextHint?: string): ExtractedEntities {
    const entities: ExtractedEntities = {};

    const quantity = parseQuantityFromText(text);
    if (quantity !== undefined) {
      entities.quantity = quantity;
    }

    const isAnaphoric = ANAPHORA_KEYWORDS.some((kw) => new RegExp(`\\b${kw}\\b`).test(text));
    if (isAnaphoric) {
      entities.isAnaphoric = true;
    }

    for (const { pattern, filter } of DIETARY_PATTERNS) {
      if (pattern.test(text)) {
        entities.dietaryFilter = filter;
      }
    }

    // Attempt to extract an item name by stripping known command verbs
    // and filler words - a lightweight stand-in for what a real LLM
    // would do via structured extraction against the menu catalogue.
    const itemName = this.extractItemName(text);
    if (itemName) {
      entities.itemName = itemName;
    } else if (isAnaphoric && contextHint) {
      // Fall back to the context hint (last referenced item name) when
      // the utterance is anaphoric and no explicit item was named.
      entities.itemName = contextHint;
    }

    return entities;
  }

  /** Strips filler/command words to approximate the remaining item name
   * span. Real LLMs would do this via few-shot structured extraction;
   * here we use a deterministic word-filter approach. */
  private extractItemName(text: string): string | undefined {
    const stopPhrases = [
      "i would like", "i'd like", "i'll have", "can i get", "give me",
      "i want", "add", "order", "one more", "another", "please", "get me",
      "remove", "delete", "take off", "make it", "change it to",
      "do you have", "is", "available", "actually",
    ];

    let cleaned = text;
    for (const phrase of stopPhrases) {
      cleaned = cleaned.replace(new RegExp(`\\b${phrase}\\b`, "g"), " ");
    }

    // Strip leading numbers/quantity words that survived.
    cleaned = cleaned.replace(/\b\d+\b/g, " ");
    const numberWords = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "a", "an", "couple", "double", "single"];
    for (const word of numberWords) {
      cleaned = cleaned.replace(new RegExp(`\\b${word}\\b`, "g"), " ");
    }

    cleaned = cleaned.replace(/\s+/g, " ").trim();

    // Reject overly short/generic leftovers (likely not a real item name).
    if (cleaned.length < 3) return undefined;
    if (["it", "that", "this", "the"].includes(cleaned)) return undefined;

    return cleaned;
  }

  /** Confidence heuristic: pattern-matched intents start reasonably
   * confident; correction language and very short utterances reduce
   * confidence to trigger clarification flows more often, mirroring how
   * a real LLM's self-reported confidence might behave. */
  private resolveConfidence(text: string, intent: Intent): number {
    if (intent === Intent.Unknown) return 0.2;

    let base = 0.75;
    const rule = INTENT_RULES.find((r) => r.pattern.test(text) && r.intent === intent);
    if (rule) base = rule.confidence;

    const hasCorrection = CORRECTION_KEYWORDS.some((kw) => text.includes(kw));
    if (hasCorrection) base -= 0.05;

    if (text.split(" ").length <= 1) base -= 0.15;

    return Math.max(0, Math.min(1, base));
  }
}

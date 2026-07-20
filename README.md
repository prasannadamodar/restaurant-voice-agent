# 🍽️ Restaurant Steward Voice Agent

A production-grade **orchestration layer** for an AI voice agent that
takes restaurant orders. Built to demonstrate agentic reasoning, tool
calling, grounded knowledge retrieval, and robust conversational state
management — with speech and language-model boundaries deliberately
mocked so the focus stays entirely on **orchestration architecture**,
not on any specific third-party AI provider.

This is not a chatbot demo. It's a CLI application structured the way a
real AI engineering team would structure the "brain" of a voice agent
before wiring it up to production STT/TTS/LLM providers.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Architecture](#architecture)
- [Folder Structure](#folder-structure)
- [Installation](#installation)
- [Running the Agent](#running-the-agent)
- [Running Tests](#running-tests)
- [Sample Conversations](#sample-conversations)
- [Engineering Decisions](#engineering-decisions)
- [Tradeoffs](#tradeoffs)
- [Error Handling](#error-handling)
- [Replacing the Mocks (Production Migration)](#replacing-the-mocks-production-migration)
- [Scalability](#scalability)
- [Future Improvements](#future-improvements)

---

## Project Overview

The agent plays the role of a restaurant steward: it can discuss the
menu, make recommendations, check item availability, take and modify
orders, and check the customer out — all through a text-based CLI that
simulates a full voice pipeline.

**Core capabilities:**

- 12 supported intents (greeting, menu questions, recommendations,
  ordering, quantity modification, removal, availability checks, order
  summary, cancellation, checkout, goodbye, and graceful unknown
  handling)
- Conversational memory that resolves ambiguous references like *"make
  it two"*, *"remove that"*, and *"actually..."* corrections without
  the customer repeating the item name
- Every menu fact (price, description, availability, recommendations)
  is **grounded** in `data/menu.json` — the agent cannot hallucinate a
  price or invent an item
- A clarification flow that asks the customer to disambiguate rather
  than guessing when multiple menu items could match what they said
- Full session state (order, running total, conversation history, last
  referenced item, pending clarifications) persisted across turns

---

## Architecture

```
User (typed input, simulating speech)
        |
        v
+------------------+
|   Mock STT        |  src/mock/stt.ts
|  transcribe()      |  "audio" -> text
+---------+----------+
          v
+-------------------------------------------------------------+
|                     ORCHESTRATOR (Brain)                     |
|                  src/agent/orchestrator.ts                   |
|                                                                |
|   1. Record customer turn (StateManager)                     |
|   2. Recognize intent (IntentRecognizer -> Mock LLM)          |
|   3. Resolve context / anaphora (ContextManager)              |
|   4. Call tools (checkAvailability, addToOrder, etc.)         |
|   5. Update state (StateManager)                              |
|   6. Generate grounded response (ResponseGenerator)           |
|   7. Record agent turn (StateManager)                         |
+---------+--------------------------------------------------+-+
          |                                                    |
          v                                                    v
+--------------------+                             +----------------------+
|      Tools          |                             |    Services           |
|  checkAvailability   |<----------------------------|  MenuService           |
|  findMenuItem        |                             |  OrderService          |
|  addToOrder          |                             |  ConversationService   |
|  modifyOrder         |                             +-----------+-----------+
|  getOrderSummary      |                                        |
|  recommendItems       |                                        v
+-----------------------+                             +----------------------+
                                                        |   data/menu.json      |
                                                        |  (single source        |
                                                        |   of truth)             |
                                                        +----------------------+
          ^
          | typed response
          v
+------------------+
|   Mock TTS        |  src/mock/tts.ts
|    speak()        |  text -> "synthesized voice"
+------------------+
```

### Layered responsibilities

| Layer | Responsibility | Never does |
|---|---|---|
| `app.ts` / `main.ts` | I/O wiring, CLI loop, dependency injection | Business logic |
| `agent/orchestrator.ts` | Coordinates the full pipeline per turn | Direct menu/order data access |
| `agent/intentRecognizer.ts` | Classifies intent + extracts entities | Mutating state |
| `agent/contextManager.ts` | Resolves anaphora ("it", "that") against memory | Calling tools directly |
| `agent/stateManager.ts` | Owns session lifecycle & all state mutation | Business rules (delegates to services) |
| `agent/responseGenerator.ts` | Turns tool results into natural language | Fabricating facts not present in tool output |
| `tools/*` | Typed, single-purpose actions (the "hands") | Formatting user-facing text |
| `services/*` | Business rules & data access (menu, order, conversation) | Conversational reasoning |
| `mock/*` | Simulated STT / TTS / LLM provider boundaries | Anything beyond their interface contract |

---

## Folder Structure

```
restaurant-voice-agent/
├── README.md
├── package.json
├── tsconfig.json
├── .env.example
├── .gitignore
├── src/
│   ├── app.ts                    # CLI loop (I/O only)
│   ├── main.ts                   # Composition root / dependency injection
│   ├── types/
│   │   ├── menu.ts
│   │   ├── order.ts
│   │   └── conversation.ts
│   ├── agent/
│   │   ├── orchestrator.ts       # THE BRAIN
│   │   ├── intentRecognizer.ts
│   │   ├── responseGenerator.ts
│   │   ├── contextManager.ts
│   │   ├── stateManager.ts
│   │   └── memory.ts
│   ├── tools/
│   │   ├── checkAvailability.ts
│   │   ├── addToOrder.ts
│   │   ├── modifyOrder.ts
│   │   ├── getOrderSummary.ts
│   │   ├── recommendItems.ts
│   │   └── findMenuItem.ts
│   ├── services/
│   │   ├── menuService.ts
│   │   ├── orderService.ts
│   │   └── conversationService.ts
│   ├── mock/
│   │   ├── stt.ts
│   │   ├── tts.ts
│   │   └── llm.ts
│   ├── data/
│   │   └── menu.json
│   └── utils/
│       ├── constants.ts
│       ├── helpers.ts
│       └── logger.ts
├── tests/
│   ├── availability.test.ts
│   ├── modifyOrder.test.ts
│   ├── state.test.ts
│   └── intent.test.ts
└── sample-conversations/
    ├── conversation1.md
    └── conversation2.md
```

---

## Installation

Requires **Node.js 18+** and **npm**.

```bash
git clone <this-repo-url>
cd restaurant-voice-agent
npm install
cp .env.example .env   # optional — no keys required to run
```

---

## Running the Agent

```bash
npm run dev
```

You'll be dropped into an interactive CLI:

```
======================================================================
🍽️  Restaurant Steward Voice Agent
======================================================================
Type your message and press Enter. Type "exit" to quit.

Customer: what do you recommend?

🔊 Synthesizing voice...
Agent: I'd recommend: Paneer Tikka (₹220) - Chunks of cottage cheese...
```

Type `exit` or `quit` at any time to end the session. See
[`sample-conversations/`](./sample-conversations) for full annotated
transcripts.

To build and run the compiled JavaScript instead:

```bash
npm run build
npm start
```

---

## Running Tests

```bash
npm test            # single run
npm run test:watch  # watch mode
```

The suite (31 tests across 4 files) covers:

- **`availability.test.ts`** — available/unavailable/low-stock items,
  alternative suggestions, unknown items, case-insensitive lookup
- **`modifyOrder.test.ts`** — absolute quantity sets, removals,
  zero-quantity-as-removal, quantity merging on repeated adds, missing
  quantity handling
- **`state.test.ts`** — session creation, turn recording, order
  persistence, last-referenced-item tracking, pending clarification
  tracking, session isolation
- **`intent.test.ts`** — classification across all 12 intents, entity
  extraction (digit and spelled-out quantities), anaphora detection,
  dietary-question vs. availability-check disambiguation, low-confidence
  fallback to `UNKNOWN`

---

## Sample Conversations

Two fully annotated conversation logs are included:

- **[`conversation1.md`](./sample-conversations/conversation1.md)** —
  Normal order flow: greeting → recommendation → multiple additions →
  summary → checkout.
- **[`conversation2.md`](./sample-conversations/conversation2.md)** —
  Edge cases: an unavailable item with grounded alternatives, a
  quantity correction resolved via anaphoric memory ("actually make it
  three"), a dietary recommendation, and order cancellation.

Each turn is annotated with the intent classified, tools invoked, and
resulting state changes.

---

## Engineering Decisions

**Clean separation between reasoning and data.** The orchestrator never
touches `menu.json` directly — it goes through `MenuService`, which is
the single source of truth. This is what makes the "no hallucination"
guarantee auditable: every price or availability claim in
`ResponseGenerator` traces back to a typed tool result.

**Tools return typed results, never strings.** Each tool
(`checkAvailability`, `addToOrder`, etc.) returns a structured object.
`ResponseGenerator` is the *only* place natural language is assembled.
This means tool logic is trivially unit-testable without any string
matching, and swapping the "voice" of the agent (tone, language) never
risks touching business logic.

**State is never mutated in place.** `StateManager` always produces a
new `SessionState` object per update (`{ ...state, ... }`). This makes
state changes traceable, easy to reason about, and safe to log/replay.

**Anaphora resolution lives in one place.** `ContextManager` is the sole
authority for resolving "it"/"that"/"one more" against
`lastReferencedItem`. Every intent handler that needs to resolve an item
reference (order, modify, remove) calls the same method, so behavior is
consistent regardless of which intent triggered it.

**The mock LLM is rule-based but interface-compatible with a real one.**
`MockLanguageModel` implements `LanguageModel.interpret()`, returning
the same `{ intent, entities, confidence }` shape a real structured-
output LLM call would return. This means `IntentRecognizer` and
everything above it has zero knowledge of *how* interpretation happens.

**Clarification is a first-class conversational state**, not an
exception. `SessionState.pendingClarification` means the orchestrator
checks for an outstanding question *before* running normal intent
classification on the next turn — so "Paneer Tikka" correctly resolves
an earlier "did you mean Paneer Tikka or Paneer Butter Masala?" rather
than being (mis)classified as some new intent.

---

## Tradeoffs

- **Rule-based mock LLM vs. true NLU.** The mock intent classifier uses
  ordered regex rules rather than an embedding-based or LLM-based
  classifier. This is deterministic and dependency-free (ideal for this
  assessment) but less robust to novel phrasing than a real LLM would
  be. The `LanguageModel` interface is designed so this is a drop-in
  swap, not a rewrite.
- **In-memory session store.** `StateManager` holds sessions in a
  `Map`, which is perfect for a single-process CLI but would not
  survive a restart or scale across multiple instances. See
  [Scalability](#scalability).
- **Clarification always defaults to "order" intent.** When a
  clarification is resolved (e.g. the customer names one of the
  candidate items), the orchestrator currently assumes the original
  intent was `ORDER_ITEM`. A more sophisticated version would
  remember the *original* intent that triggered the clarification and
  resume that exact flow (e.g. resuming an `AVAILABILITY_CHECK` rather
  than always defaulting to ordering).
- **Single-turn confidence threshold, not full dialogue-level
  confidence.** Low-confidence intents currently still proceed (with a
  debug log) rather than always triggering clarification, to avoid the
  agent feeling overly hesitant in the CLI demo.

---

## Error Handling

The system gracefully handles:

| Scenario | Behavior |
|---|---|
| Unknown item name | `findMenuItem` returns no match → agent offers to recommend something similar |
| Unavailable item | `addToOrder`/`checkAvailability` detect `availability: "unavailable"` → agent explains and suggests same-category alternatives |
| Ambiguous item reference | Multiple menu matches with close scores → `pendingClarification` set, agent asks a disambiguating question |
| Negative quantity | Explicit rejection with a suggestion to remove the item instead |
| Zero quantity | Treated as an implicit removal (matches real-world intent) |
| Modifying an empty order | Agent tells the customer there's nothing to modify yet |
| Invalid/unrecognized command | Falls through to `Intent.UNKNOWN` with a friendly re-prompt, never a stack trace |
| Runtime exceptions | `app.ts` wraps each turn in try/catch, logs the error, and responds gracefully instead of crashing the CLI |

---

## Replacing the Mocks (Production Migration)

The entire point of the mock boundaries is that **only `main.ts`
changes** when moving to real providers — every consumer depends on an
interface, not a concrete class.

### Replacing the Mock LLM

1. Implement `LanguageModel` (see `src/mock/llm.ts`) in a new file, e.g.
   `src/providers/openaiLlm.ts`:
   ```ts
   export class OpenAILanguageModel implements LanguageModel {
     async interpret(transcript: string, contextHint?: string): Promise<LLMInterpretation> {
       // Call a chat completion endpoint with JSON-mode / function-calling,
       // prompting for { intent, entities, confidence }.
     }
   }
   ```
2. In `main.ts`, swap `new MockLanguageModel()` for
   `new OpenAILanguageModel(apiKey)`.
3. Nothing in `agent/`, `tools/`, or `services/` needs to change.

### Replacing the Mock STT

1. Implement `SpeechToTextEngine` (see `src/mock/stt.ts`) against a real
   audio input (e.g. a microphone stream or uploaded audio buffer) and a
   provider like Whisper or Deepgram.
2. Swap `new MockSpeechToText()` in `main.ts`.
3. `app.ts`'s CLI loop would be replaced by an audio-stream loop, but
   `orchestrator.handleTurn()` is unaffected — it only ever sees text.

### Replacing the Mock TTS

1. Implement `TextToSpeechEngine` (see `src/mock/tts.ts`) against a real
   provider (e.g. ElevenLabs, Azure Speech) that returns/plays an audio
   buffer instead of printing to console.
2. Swap `new MockTextToSpeech()` in `main.ts`.

---

## Scalability

For a production, multi-instance deployment:

- **State store**: Replace `StateManager`'s in-memory `Map` with an
  async-backed store (Redis for hot session state, Postgres for
  durable order/audit history) behind the exact same method signatures
  (`createSession`, `updateOrder`, etc.) — every call site already
  awaits these methods, so this is largely a drop-in change to the
  class internals.
- **Menu data**: `MenuService` currently reads `menu.json` from disk
  once at startup. In production this would be backed by a real
  database or CMS with cache invalidation, but the `MenuService`
  interface (`getAll`, `getById`, `search`, ...) wouldn't need to
  change for callers.
- **Horizontal scaling**: Since `Orchestrator` holds no per-instance
  mutable state itself (all state lives in `StateManager`), multiple
  orchestrator instances can run behind a load balancer once session
  state is externalized.
- **Observability**: `utils/logger.ts` is intentionally a thin
  console-based abstraction; swapping in structured logging (pino) with
  log shipping and per-session trace IDs would be a one-file change.

---

## Future Improvements

- Remember the *original* intent behind a clarification so resolving it
  can resume any flow (not just ordering).
- Multi-language support by localizing `ResponseGenerator` strings.
- Confidence-based active clarification (ask more proactively on
  borderline classifications rather than proceeding silently).
- A `checkoutConfirmation` step that requires an explicit "yes" before
  finalizing, to avoid accidental checkouts.
- Support partial-order splitting ("just the biryani for now, I'll add
  more later") and multi-party orders.
- Persisted conversation analytics (most-asked-about items, common
  clarification triggers) to guide real menu/UX improvements.

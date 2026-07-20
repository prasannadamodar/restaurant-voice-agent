# Sample Conversation 1 — Normal Order Flow

This log demonstrates a straightforward, linear ordering session: greeting,
recommendation, multiple item additions, an order summary, and checkout.
It shows the full pipeline (STT → Orchestrator → Intent Recognition →
Tool Calling → State Management → Response Generation → TTS) operating
in the "happy path" with no ambiguity or errors.

---

**Customer:** Hi there

**Agent:** Welcome! I'm your restaurant steward. I can tell you about our
menu, make recommendations, or take your order - what can I get started
for you?

> *Intent: `GREETING`*

---

**Customer:** What do you recommend?

**Agent:** I'd recommend: Paneer Tikka (₹220) - Chunks of cottage cheese
marinated in spiced yogurt and char-grilled in a tandoor.; Chicken
Biryani (₹340) - Basmati rice layered with marinated chicken,
slow-cooked with aromatic spices.; Masala Dosa (₹160) - Crisp fermented
rice-and-lentil crepe filled with spiced potato masala.

> *Intent: `RECOMMENDATION`*
> *Tool called: `recommendItems()` → grounded in `menu.json`, filtered to
> `recommended: true` items.*
> *State update: `lastReferencedItem` set to Paneer Tikka (first result).*

---

**Customer:** Add Paneer Tikka

**Agent:** Added 1 x Paneer Tikka to your order.

> *Intent: `ORDER_ITEM`*
> *Tools called: `findMenuItem()` → resolves "Paneer Tikka" with score
> 1.0 (exact match); `addToOrder()` → adds line item at ₹220.*
> *State update: order total → ₹220; `lastReferencedItem` → Paneer Tikka.*

---

**Customer:** Add Chicken Biryani

**Agent:** Added 1 x Chicken Biryani to your order.

> *Intent: `ORDER_ITEM`*
> *Tools called: `findMenuItem()` → exact match; `addToOrder()` → adds
> line item at ₹340.*
> *State update: order total → ₹560.*

---

**Customer:** Add two Cokes

**Agent:** Added 2 x Coke to your order.

> *Intent: `ORDER_ITEM`*
> *Entities extracted: `{ itemName: "coke", quantity: 2 }` (spelled-out
> number "two" parsed via `parseQuantityFromText`).*
> *State update: order total → ₹680.*

---

**Customer:** Show my order

**Agent:** Here's your order so far: 1 x Paneer Tikka (₹220), 1 x
Chicken Biryani (₹340), 2 x Coke (₹120). Total: ₹680.

> *Intent: `ORDER_SUMMARY`*
> *Tool called: `getOrderSummary()` → pure read-only projection over the
> order aggregate, no mutation.*

---

**Customer:** Checkout

**Agent:** Great, confirming your order: 1 x Paneer Tikka, 1 x Chicken
Biryani, 2 x Coke. Your total comes to ₹680. It'll be right out!

> *Intent: `CHECKOUT`*
> *State update: `order.status` → `completed`.*

---

## Summary

| Step | Intent | Tools Invoked | Order Total After |
|---|---|---|---|
| 1 | GREETING | — | ₹0 |
| 2 | RECOMMENDATION | recommendItems | ₹0 |
| 3 | ORDER_ITEM | findMenuItem, addToOrder | ₹220 |
| 4 | ORDER_ITEM | findMenuItem, addToOrder | ₹560 |
| 5 | ORDER_ITEM | findMenuItem, addToOrder | ₹680 |
| 6 | ORDER_SUMMARY | getOrderSummary | ₹680 |
| 7 | CHECKOUT | getOrderSummary | ₹680 (completed) |

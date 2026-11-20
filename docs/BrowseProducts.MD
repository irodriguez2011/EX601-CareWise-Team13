# Browse FSA-Eligible Products and Add Them to a Budget
- User searches eligible products by keyword so they can quickly find items they plan to buy (R1)
- User filters eligible products by category so they only see items related to the budget they're planning (R2)
- User adds a product with a quantity to one of their category budgets to plan spending before buying (R3)
- User sees the estimated cost of each planned purchase and the total planned for a budget (R4)
- User changes the quantity of, or removes, a planned purchase so the plan stays accurate (R5)

### Rules / invariants
- A product can only be added to a budget if it is FSA eligible. (R3)
- A planned purchase's quantity must always be at least 1. To get to zero, the user removes it instead. (R3, R5)
- The same product cannot appear twice in the same budget. Adding it again increases the quantity of the existing planned purchase. (R3)
- A budget's total planned amount always equals the sum of its planned purchases' estimated costs. (R4)

### Out of scope
HSA accounts and HSA-only products, checkout/purchasing, linking an FSA account, spending alerts, editing the product catalog, connecting to a real database (mock JSON for now), sharing budgets with family, AI transaction tagging and chatbot.

Buying stays out of scope: each product links to a search on FSA Store ("Find on FSA Store ↗", new tab), so members plan in CareWise and buy on the retailer's site. Product photos are free-license stock photos, not FSA Store's (their terms forbid reuse). See [`adr/PRODUCTS-ADR-0004`](adr/PRODUCTS-ADR-0004-product-photos-and-store-links.md).


Later decisions for this slice are in [`adr/PRODUCTS-ADR-0003`](adr/PRODUCTS-ADR-0003-show-budget-fit-as-a-derived-flag.md) (Products page: budget fit, past years, change/remove, planning rules).

## ADR:
ADR-001: Keep the FSA eligibility check simple instead of adding an eligibility rule interface
Status: Accepted
Date: 2026-10-05

**Principle in focus:** Open/Closed
**Decision path:** Restraint

## Context (the situation and the forces)
CategoryBudget only accepts products that are FSA eligible. It checks this by calling `EligibleProduct.is_fsa_eligible()`, which reads the product's own `fsa_eligible` flag. I considered applying Open/Closed by creating an `EligibilityRule` abstract base class with an `FsaEligibilityRule` implementation, so that an `HsaEligibilityRule` could be added later without editing CategoryBudget. However, HSA support is only a possibility for a later iteration, not a commitment, so the interface would have only one real implementation.

## Decision (what you chose)
Do not abstract yet. Keep `is_fsa_eligible()` as a simple method on EligibleProduct. If the team commits to HSA, revisit this decision and introduce an eligibility abstraction at that point, when there is a real second case to justify it.

## Consequences (what it buys and what it costs)
+ The design stays small and easy to read, with one clear place where eligibility is checked.
+ There are no extra classes or files with only one implementation to maintain.
- If HSA is added, CategoryBudget and EligibleProduct will need to be edited, which goes against Open/Closed at that time.
- That future change is deferred, not avoided, so this ADR will need to be revisited if HSA is committed.

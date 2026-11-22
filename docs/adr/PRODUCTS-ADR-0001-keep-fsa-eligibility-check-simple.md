# PRODUCTS-ADR-0001: Keep the FSA eligibility check simple instead of adding an eligibility rule interface

> Previously named ADR-001 in `docs/BrowseProducts.MD`. Renamed PRODUCTS-ADR-0001 on 2026-11-21 when it was moved into `docs/adr`.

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

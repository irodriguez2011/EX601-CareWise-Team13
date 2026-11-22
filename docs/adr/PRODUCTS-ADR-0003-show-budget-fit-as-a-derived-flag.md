# ADR-0003 (Products): Show whether a product fits the budget as a derived flag, not a filter or a rule

**Status:** Accepted by the slice owner (Option B), 2026-11-16. Team sign-off still pending.
**Date:** 2026-11-16
**Deciders:** Isamar Rodriguez (Products slice). Needs sign-off from Nathan Bui (Category budgets: meaning of "remaining") and Serena Lim (Dashboard: shows "remaining").
**Scope:** MVP only. Checkpoint 1 Section 4 lists the MVP as FR-01, FR-05, FR-06, FR-08, FR-09, FR-11, FR-14 and FR-15. For this slice, that is FR-11, FR-14 and FR-15 (see "MVP scope for the Products page" below).
**Checkpoint 1 version checked:** `Checkpoint_1_EX601-CareWise-Team13.docx (1).pdf` (2026-11-16) was compared with `Checkpoint_1_EX601-CareWise-Team13.docx.pdf` (2026-10-18). All 27 pages have identical text. The only rendered difference is a sub-pixel shift in the page-1 title. Nothing in this ADR depends on which version is used.
**Related:** [Browse products slice](../BrowseProducts.MD) and its [PRODUCTS-ADR-0001](PRODUCTS-ADR-0001-keep-fsa-eligibility-check-simple.md) (previously ADR-001), [DASH-ADR-014](DASH-ADR-014-one-shared-domain.md), Checkpoint 1 Section 5 and Screen 3, A2 (`rodriguez_a2.pdf`)

## Context

The Products page should help the member see what they can afford with the budget they just set. The Checkpoint 1 Screen 3 wireframe shows Budget, Spent, Remaining and Planned for the budget, plus a "Left after plan" figure.

The forces:

- **The requirements define "eligible" as FSA-eligible products in the budget's category.** Price is not part of it. FR "products page opened from that budget": *"eligible products of that category are listed."* R1 search: *"only matching eligible products are listed."*
- **The domain keeps planned and spent apart on purpose.** Checkpoint 1 Section 5 merged CategoryBudget (Rodriguez) and SpendingBudget (Nathan) into one `CategoryBudget` with two separate derived values: `/totalPlanned` (planned purchases) and `/amountSpent` (transactions). It lists Transaction and PlannedPurchase as "kept separate on purpose."
- **No rule blocks planning past the limit.** A2 tests U7–U9 (`backend/tests/products/test_blackbox_plan_totals.py:59-67`) assert that totals of $99.99, $100.00 and $100.01 on a $100.00 budget are all accepted and reported exactly.
- **Other slices depend on today's `CategoryBudget` methods meaning "spent from transactions only":**
  - `DashboardView.show_budgets` (`presentation/dashboard_view.py:49-52`) shows `calculate_remaining(spent)`, `is_threshold_reached(spent)` and `is_exceeded(spent)`.
  - `BudgetService.evaluate_budget` (`budget/services.py:48-50`) creates alerts from `is_exceeded` / `is_threshold_reached`.
  - In both, `spent` comes from `SpendingService.get_budget_spent` (transactions only).
- **The domain never calls a repository** (Checkpoint 1 Section 6; Low Coupling). `CategoryBudget` cannot look up its own spent amount. Callers pass it in, as the existing methods already do.
- **Baseline:** 127 tests pass, 3 skipped (PostgreSQL DSN not set), on 2026-11-16.

## Decision

Show every FSA-eligible product the search or category filter returns. For each one, compute a derived **fits / over budget** flag, and show **Left after plan** for the budget. Nothing is hidden and nothing is blocked.

- Calculate **Left after plan** = `budget.calculate_remaining(amount_spent) - budget.calculate_total_planned()`.
  - **MVP:** this lives in the Products slice (`backend/carewise/products/`) and uses only `CategoryBudget`'s existing public methods, so no shared domain file is edited.
  - **Later:** if another slice needs the figure, move it onto `CategoryBudget` as `calculate_left_after_plan(amount_spent)` (Information Expert). That is a team decision.
- "Fits" is `price × chosen quantity <= left after plan`. It is computed when the page is built (controller or view model), from values passed in. It is never stored.
- The existing methods stay unchanged: `calculate_remaining`, `is_exceeded`, `is_threshold_reached`, `add_planned_purchase` and `calculate_total_planned`.

### What "Left after plan" means

The budget header shows four figures that come from two different sources. "Left after plan" combines them:

| Figure | Formula | Source | Wireframe (Dental 2026) |
|---|---|---|---|
| Budget | `budget_amount` | set on Budget setup | $400.00 |
| Spent | sum of matching transactions | money **already spent** (`SpendingService`) | $300.00 |
| Remaining | Budget − Spent | `calculate_remaining(spent)`; also shown on the dashboard | $100.00 |
| Planned | sum of price × quantity | money the member **intends** to spend (`calculate_total_planned()`) | $57.97 ($39.99 × 1 + $8.99 × 2) |
| **Left after plan** | **Remaining − Planned** | computed in the Products slice from Remaining and Planned | **$42.03** |

In plain words, it is what would still be left in this budget if the member bought everything on the plan.

- A product **fits** if `price × chosen quantity <= Left after plan`. With $42.03 left, the $17.99 cold sore treatment fits at quantity 2 ($35.98) but not at quantity 3 ($53.97).
- It can be **negative**. That means the plan, or spending already done, goes past the budget. Nothing is blocked; the page shows the amount over.
- It is **never stored**, and it never appears on the dashboard. "Remaining" keeps its transactions-only meaning everywhere.
- **Known limitation (MVP):** a planned purchase is not linked to the transaction that happens when the member actually buys the item, and checkout is out of scope. Once the item is bought, it counts in both Spent and Planned until the member removes it from the plan, so Left after plan reads too low by that amount. This is acceptable for the MVP; the page note should say "Nothing is purchased here."

### MVP scope for the Products page

| FR | Priority | In MVP? | What the page needs |
|---|---|---|---|
| FR-11: show eligible products in the budget's category, opened from that budget | Must | Yes | Load the budget by `budget_id`, then `filter_by_category(budget.category.category_id)`; header with Budget, Spent, Remaining |
| FR-14: add a product with quantity ≥ 1; re-adding increases quantity | Should | Yes (listed in MVP) | Quantity stepper + "Add to budget" → `BudgetPlanningController.add_product_to_budget` |
| FR-15: show each estimated cost and the total planned | Must | Yes | Planned-purchases panel, Total planned, and Left after plan (this ADR) |
| FR-12: keyword search | Could | No | Leave the search box out, or render it disabled |
| FR-13: filter by other categories | Should | No | No category chips; the page shows only the budget's own category |
| FR-16: change quantity or remove | Should | Added after the MVP (2026-11-19) | See "Changing or removing a planned product" below |

Leaving out FR-13 for the MVP also closes gap 3 below (a Vision product added to a Dental budget), because the page only ever lists the budget's own category.

### Changing or removing a planned product (FR-16, added 2026-11-19)

FR-16 is R5 in `docs/BrowseProducts.MD` ("change the quantity of or remove a planned purchase"). Demo feedback: the quantity stepper and "+ Add more" looked like two controls for the same thing. The stepper meant "how many to add this time", so with 2 planned, picking 3 and clicking Add more gave 5, and nothing could be lowered or removed. A first version put the quantity box and a Remove button on the product card *and* an × in the panel; review found that was still two places editing the same plan. The page now works like a shopping cart, with **one place to change the plan**:

- **Product cards only add, and all look the same:** quantity box (− / type a number / +), "+ Add to budget" and the fit hint. A product already in the plan also shows "✓ In your plan × n", so the box clearly means "how many to add", and adding puts that many on top (A2 D2) with no message. (Tried and dropped after review: no controls on planned cards, then a lone "+ Add 1 more". Both made planned cards look different from the rest.)
- **The Planned purchases panel is the cart.** Each row has − [n] + to set the planned quantity and an × to remove the row. +/− save at once; a typed number saves on Enter or when the box loses focus. No message is shown for a quantity change (the new number is the feedback). A failed save shows on that row and the old number comes back.
- **Never below 1:** − stops at 1 and an empty or 0 entry puts the last value back; to drop a product the user clicks ×. This matches `PlannedPurchase.update_quantity` and R5's rule.
- **Earlier plan years** stay view-only: no quantity boxes or ×.

Backend: `PUT /api/products/planned-purchases/{product_id}` (JSON `{user_id, account_id, budget_id, quantity}`) and `DELETE /api/products/planned-purchases/{product_id}?user_id=&account_id=&budget_id=`. Both are in `ProductPageController` (`change_quantity`, `remove_product`) with the same ownership check as the rest of the page, and both call the A2 `BudgetPlanningController.update_planned_quantity` / `remove_planned_purchase`, so the rules stay in the domain. They name the planned purchase by **product id**, because the plan store keeps `(product_id, quantity)` lines and purchase ids are new on every load. A product not in the plan is 404; a quantity below 1 is 400. `POST` still adds to an existing quantity (A2 D2); the page just no longer uses it for products already in the plan.

### Planning rules the API enforces (added 2026-11-19)

A design review found three rules that only the page enforced. Anyone calling the API directly (another client, a test script, a typo in a request) could break them, and each was confirmed with a real request that the API accepted (200). They are now checked in `ProductPageController` before any change is saved, so add, change and remove all go through them. Each refusal is a 400 with a plain message, and nothing is saved.

| Rule | Why it matters | Before | Now |
|---|---|---|---|
| **1. A budget only plans products of its own category.** | Spending is matched to a budget by `category_id`. A Vision product in a Dental plan would make the Dental plan count money the member will actually spend from Vision. | Reading glasses added to the Dental budget: 200 | 400 "Reading glasses is a Vision product. It can't be added to a Dental budget." |
| **2. A plan year that has ended can't be changed.** | Money in an ended FSA year can no longer be spent (use it or lose it), so planning for it is meaningless, and history should stay as it was. Budget setup already applies this rule (`PlanYear.has_ended`, `PlanYearClosedError`); Products now uses the same one. | Adding to the 2023 Dental budget: 200 | 400 "The 2023 plan year ended on Dec 31, 2023. Plans can only be changed for the current plan year." The last day of the year is still open. Viewing is still allowed. |
| **3. At most 99 of one product.** | A plan is for the current plan year, and FSA purchases are meant for use in that year, so 1,000,000 of an item is a typo, not a plan. Without a cap one bad request planned $39,990,000. | Quantity 1,000,000: 200 | 400 "You can plan at most 99 of one product." The merged total counts (90 planned + 10 more is refused). The quantity box stops at 99. |

**Where the checks live:** in `ProductPageController` (`products/page.py`), next to the ownership check, not in the shared `CategoryBudget`. That keeps the A2-tested `add_planned_purchase` (and its CFG, C(G) = 5) unchanged, the same reason the ownership check went there (Action item 4). If the team moves these into the domain later, the tests carry over.

**Today's date:** rule 2 needs "today". Writes accept the same optional `as_of` as `GET /budgets` and Budget setup, so the demo personas' dates work. The controller takes an injectable `today` (like `BudgetController`), and the tests pin it, so they don't start failing on Jan 1, 2027.

**Not changed (team decisions, see the review):** planning grace-period money, checking the FSA account balance as well as the category budget, and how an overspent budget shows in Left after plan.

### How the page opens: budget picker (added 2026-11-17)

FR-11 says the page is "opened from that budget," and every view needs one budget: it decides the products, the header numbers, and where "Add to budget" saves. But no button opened the page *for* a budget, and the Sidebar's Products link (turned on 2026-11-17) had no budget to pass. So the page has a **Budget picker**:

- Opened **without** a budget in the URL (e.g. from the Sidebar): it opens the user's first budget, sorted by category name, and writes it into the URL.
- Opened **with** `account_id` and `budget_id`: it opens that budget.
- The picker switches budgets. Each view is still "products for one budget," so FR-11 holds.
- **Not the same as the category chips (FR-13).** Chips filter *products* by category inside one budget; the picker chooses *which budget* is being planned.
- The list comes from a new endpoint, `GET /api/products/budgets?user_id=`: budgets of the current plan year in the user's **own** accounts (`find_accounts_for_user`), so another user's budget can never appear in it.
- A "Find products" link on each dashboard budget row would still be a useful shortcut, but it's no longer needed to reach the page. It's in Serena's `BudgetList.jsx`, so it's a team item.

## Options Considered

### Option A: Hide products that do not fit (filter by price)

| Dimension | Assessment |
|---|---|
| Complexity | Medium: `ProductCatalog` or the controller needs the budget and its spent amount |
| Domain impact | No existing test breaks, but `ProductCatalog` gains a dependency on budget and spending data (more coupling) |
| Requirement fit | **Conflicts** with the Checkpoint 1 acceptance checks ("eligible products of that category are listed"; search lists "only matching eligible products") |
| UX | A product the member searched for can vanish, with no reason shown |

**Pros:** short list; "eligible to buy" read literally.
**Cons:**
- Fails the acceptance checks.
- Results change whenever a new transaction posts.
- A member who is over budget sees an empty page.
- The list goes out of date mid-session: after adding one item, others disappear.

### Option B: Show all, flag over-budget products, show Left after plan (chosen)

| Dimension | Assessment |
|---|---|
| Complexity | Low: one derived method plus a per-row flag |
| Domain impact | **Additive only.** No existing method changes, so the dashboard, alerts and the 24 products tests are untouched |
| Requirement fit | Matches the Checkpoint 1 requirements, the Screen 3 wireframe ("Left after plan $42.03") and A2 U7–U9 |
| UX | The member sees everything, plus a clear signal about what fits |

**Pros:**
- Keeps the separation between planned and spent.
- Follows Information Expert: `CategoryBudget` already holds both the budget amount and the planned purchases.
- The fit check is easy to test.

**Cons:**
- The list isn't shortened.
- The member can still plan past the limit. This is deliberate, but the UI has to make it clear.

### Option C: Enforce in the domain (`add_planned_purchase` rejects a purchase that exceeds what's left)

| Dimension | Assessment |
|---|---|
| Complexity | High |
| Domain impact | **Breaks things:** A2 U9 (expects $100.01 accepted); `add_planned_purchase` gains a 5th decision point (C(G) goes from 5 to 6, invalidating A2 Part 3); the signature needs `amount_spent`, so `BudgetPlanningController`, T1–T10, Paths 1–5 and the Checkpoint 1 sequence change |
| Requirement fit | Adds a new invariant that no requirement asks for |
| UX | A plan that was valid can become "invalid" later, once new transactions post |

**Pros:** strict.
**Cons:**
- Makes a time-dependent fact (spent) part of a structural rule.
- Rewrites tested, documented behavior.

### Option D: Make "remaining" subtract planned purchases

| Dimension | Assessment |
|---|---|
| Complexity | Low code, high blast radius |
| Domain impact | **Breaks other slices.** The dashboard's "remaining" (`dashboard_view.py:49`) would change for every budget. Planned purchases would mix into Nathan's spent/remaining semantics, against Checkpoint 1 Section 5 ("kept separate on purpose") and Budget Rule 4 (spent comes only from transactions) |
| Requirement fit | Contradicts the wireframe, which shows Remaining and Left after plan as two separate numbers |

**Pros:** no new method.
**Cons:** silently changes numbers on another member's slice.

## Trade-off Analysis

The real tension is between "eligible to buy" and "eligible." Treating price as part of eligibility (Options A and C) helps a member skimming the page. The cost is a list that changes when transactions post, and a contract change to requirements and tests that two other slices and the A2 report rely on.

Option B gets the same answer to "can I afford this?" through a flag. It keeps "eligible" meaning what Checkpoint 1 says it means.

Option D was the tempting shortcut, and the most dangerous one: it would change the dashboard's numbers without touching dashboard code.

Option B is the only option where every existing call site's inputs, outputs and meaning stay the same.

## Domain-safety check (how B was verified against the rest of the code)

| Consumer | What it uses | Effect of B |
|---|---|---|
| `DashboardView.show_budgets` | `calculate_remaining`, `is_threshold_reached`, `is_exceeded` with spent | None: methods unchanged |
| `BudgetService.evaluate_budget` / alerts | `is_exceeded`, `is_threshold_reached` | None |
| `BudgetService.create_budget` / `update_budget` | constructor, `update_budget` | None |
| `SpendingService.get_budget_spent` | `calculate_amount_spent` | None: B consumes its result, doesn't change it |
| `data/mapping._budget` (JSON/Postgres load) | constructor | None: no new stored field |
| `BudgetPlanningController` + A2 tests (T1–T10, U1–U9, Paths 1–5) | planned-purchase methods | None: `add_planned_purchase` CFG unchanged (C(G) = 5) |
| `sql/schema.sql` | `category_budgets` columns | None: derived, not stored |

Edge cases the new method must handle (tests to write first):

- **Budget already exceeded** (spent > amount): left after plan is negative and every product shows as over budget. It must not raise, matching `calculate_remaining`, which already allows negatives.
- **Product already in the plan:** its current cost is already inside total planned. "Fits" tests only the *added* `price × qty`, not the merged total.
- **Exact boundary:** `price × qty == left after plan` counts as fits (`<=`). Check one cent below, at, and above, in the same style as A2 C4–C6.
- **Money:** Decimal only; no float in the view model (A2 Part 4 gap 2).

## Consequences

- **Easier:** the page can show the wireframe's Left after plan and "fits" signal with no change to the dashboard, the alerts or the A2 suites. The new method is pure, so its tests need no fakes.
- **Harder:** the "fits" flag depends on spent, so the products endpoint has to call `SpendingService.get_budget_spent` for the budget. That is the same pattern the dashboard uses.
- **To revisit:**
  - If the team later wants a hard cap on planning, that is a new requirement and a new ADR. Option C's costs above are the starting point.
  - [BUDGET-ADR-002](BUDGET-ADR-002-no-budget-alert-strategy.md) (previously ADR-001 in `docs/Budget.MD`) still names `SpendingBudget`; it should say `CategoryBudget` (DASH-ADR-014).

## Found while checking (outside this decision, but they block the build)

1. **Planned purchases are not persisted.** `CategoryBudget._planned_purchases` is `init=False`. `data/mapping._budget` doesn't load them, and there's no table, JSON section or JSON/Postgres `BudgetRepository`; only in-memory ones exist. A plan made on the page is lost on reload unless a store is chosen. This needs its own decision. For the MVP, the smallest option that meets FR-15 is to keep one in-memory `BudgetRepository` for the life of the API process: the plan survives page reloads but not a server restart. A JSON file would survive restarts, at the cost of a new file format.
2. **No ownership check.** `BudgetPlanningController` accepts any `budget_id` (A2 Part 4 gap 1). **Decided (2026-11-17): add the check** in the same way as the dashboard (`DashboardController`, `account.is_managed_by(user_id)`, then 403) and budget setup (`BudgetService._authorize`).
   - **Known limitation:** the MVP has no login. `user_id` comes from the URL (`?user_id=`) and the JSON mock data, so this check enforces the Checkpoint 1 rule "only authorized users manage an account's budgets" for whoever the app treats as the user. It does not stop someone from typing another id.
   - **When login is added later,** only the source of `user_id` changes (the session instead of the URL); this check stays as it is.
3. **The category of an added product is not checked.** `add_planned_purchase` accepts a Vision product into a Dental budget. Checkpoint 1 Section 5 lists this as an open confirmation item; the wireframe's category chips make it reachable from the UI. **For the MVP, this cannot happen:** FR-13 (the category chips) is not in the MVP, so the page lists only the budget's own category.
4. **The products API doesn't exist yet.** `presentation/api.py` serves only `/api/accounts` and `/api/dashboard`, and the Sidebar's Products link is disabled (`path: null`). **Resolved 2026-11-17:** the products router is mounted in `api.py`, and the Sidebar link is on.

## Action Items

**Mine (Products slice, no shared files):**
1. [x] Choose an option: Option B (slice owner, 2026-11-16).
2. [x] Write tests first for the Left after plan / fits calculation: `backend/tests/products/test_left_after_plan.py` (below/at/above, already exceeded, product already planned).
3. [x] Implement it in `backend/carewise/products/planning.py`. Backend suite: 166 passed, 3 skipped (was 127 passed, 3 skipped).
4. [x] Ownership check, in the new `ProductPageController` (`products/page.py`) rather than in `BudgetPlanningController`, so the A2-tested controller and its tests stay unchanged. Adding a product still goes through `BudgetPlanningController.add_product_to_budget`. Tests: a different mock user gets 403.
5. [x] Build the MVP Products page (FR-11, FR-14, FR-15): backend in `products/` (`api.py`, `page.py`, `catalog.json`), frontend in `frontend/src/components/products/` and `frontend/src/api/productsApi.js`. Search, category chips, and change/remove (FR-12, FR-13, FR-16) come after the MVP.
6. [x] Budget picker (see "How the page opens"): `GET /api/products/budgets`, `BudgetPicker.jsx`, behavior tests. Page docs: `frontend/Products_FE.md`. Suites now: backend 173 passed, 3 skipped; frontend 90 passed.
6b. [x] Planning rules in the API (category match, closed plan year, at most 99; see above). Suites now: backend 294 passed; frontend 208 passed.
6a. [x] Change or remove a planned product (FR-16, see above): `PUT`/`DELETE` endpoints, `QuantityStepper.jsx`, quantity box and × on each plan-panel row, cards only add, tests. Suites now: backend 280 passed; frontend 205 passed.

**For the team meeting, 2026-11-17:**
7. [ ] Nathan and Serena sign off on Option B (that "remaining" keeps its meaning).
8. [ ] Fix the MVP list vs. priority mismatch (FR-06, FR-14, FR-10).
9. [ ] Decide how planned purchases are stored after the MVP.
10. [ ] Decide whether to add a "Find products" link on dashboard budget rows (Serena's `BudgetList.jsx`), now an optional shortcut.
11. [ ] Serena: review the edits to her files (`App.jsx` route, Sidebar link + test, `api.py` router line and CORS) and update `frontend/Dashboard_FE.md` line 89.
12. [ ] Nathan: rename `SpendingBudget` to `CategoryBudget` in `docs/adr/BUDGET-ADR-002-no-budget-alert-strategy.md` (moved from `docs/Budget.MD`).

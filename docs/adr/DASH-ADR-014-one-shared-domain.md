# DASH-ADR-014: One shared domain model for all three slices

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-15 |
| Decided by | Serena Lim |
| Type | Changed |
| Reason given by the user | Yes |

## Original (Checkpoint 1)
Section 6.2 lists one set of entities (`CategoryBudget`, `SpendingCategory`, `Transaction`, `FSAAccount`) and one set of repository interfaces shared by the dashboard, budget and products slices. ADR-003 (Checkpoint 1) connects the slices through one `CategoryBudget` and a shared `SpendingCategory`.

The code had drifted from that:
- `CategoryBudget` was defined three times (`domain/models.py`, `budget/domain.py`, `products/domain.py`). The products copy used `id`, `spending_limit` and a category name string instead of `budget_id`, `budget_amount` and `SpendingCategory`.
- `Transaction`, `SpendingCategory` and `FSAAccount` each had a second copy in `budget/domain.py`. That `Transaction` used `transaction_amount` instead of `amount` and had no `transaction_id`; that `FSAAccount` used a `managed_by` set instead of `user_id`.
- `FSARepository` and `BudgetRepository` were each defined twice. The products `BudgetRepository` raised `KeyError` for a missing budget and its `save` returned `None`, which breaks the shared contract (Section 7.1, Liskov).
- Products matched categories by name (`"First Aid"`), not by `category_id`. Budget tests used `cat-*` ids, while the database uses `c-*`.

## New
- One `CategoryBudget` in `carewise/domain/models.py`, with the field names used by `sql/schema.sql`. The methods that already existed in the other two copies moved onto it unchanged: `update_budget` and the planned-purchase methods. This brings back `update_budget`, which DASH-ADR-003 had removed, because the budget slice already uses it.
- `SpendingCategory`, `Transaction` and `FSAAccount` exist only in `domain/models.py`. `BudgetRepository` and `AlertRepository` sit next to `FSARepository` in `domain/repositories.py` with the design contract (`find_by_id` returns `None`, `save` returns the object).
- `EligibleProduct.category` is a `SpendingCategory`, and `filter_by_category` takes a `category_id`. Test fixtures use the `c-*` ids and names from `sql/account.sql`.
- The `plan_years.year_number` column is renamed `year`, the name the domain (`PlanYear.year`), the JSON cache and the API already use, so the query no longer maps one name to another.
- Nothing new was added: no new tables, no JSON changes, no new features.

## Context: the user's reason
"if the field cause conflict or duplication, we need to update it" and "we do not need to add extra things if not already in code".

## Consequences (an assessment, not the user's words)
**Benefits**
- Each field has one name from SQL through to the domain in every slice, so the three pages can share one budget.
- Behaviour is unchanged: the same 120 tests pass with no assertion edited, and the dashboard output for every seed account is identical to before.

**Costs**
- Callers of `filter_by_category` pass an id (`"c-dental"`) instead of a name.
- An unknown budget in products now raises `LookupError` instead of `KeyError` (`KeyError` is a subclass of it).
- A local database built from the old `sql/schema.sql` still has `year_number`; drop it and reload `sql/schema.sql` and `sql/account.sql`.
- `FSAAccount` has one owner (`user_id`); several managers per account (family sharing) would need a change. That feature is out of scope.

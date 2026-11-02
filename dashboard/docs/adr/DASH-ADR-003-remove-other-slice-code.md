# DASH-ADR-003: Remove code that belongs to other slices or has no caller

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-01 |
| Decided by | The user, with Claude Code |
| Type | Removed |
| Reason given by the user | Yes |

## Original (Checkpoint 1)
The earlier code kept tables for other slices (`budget_alerts`, `eligible_products`, `planned_purchases`, "their tables already exist" in the old README) and `CategoryBudget.update_budget()` (budget editing, Nathan's slice). It also carried `CategoryBudget.status`, `FSAAccount.find_plan_year_by_year()` and a `spending_categories` list in the JSON export.

## New
Removed the three tables, `update_budget()` and its tests, `CategoryBudget.status` (column, field and query), `find_plan_year_by_year()` (only tests called it) and `spending_categories` from the JSON cache (budgets already carry their category name). Kept: constructor validation for Rules 1 and 2 (amount above 0, threshold above 0 and at most 100), which `CategoryBudget` still enforces when it is built. `FSAAccount.find_plan_year()` stays because Checkpoint 1 lists it.

## Context: the user's reason
"We only want features generated for dashboard and alerts." (for the tables and `update_budget`). The other removals below were made by Claude Code while implementing and were not individually asked about.

## Consequences (an assessment, not the user's words)
**Benefits**
- Schema and code contain only what the dashboard reads.
- Fewer tests to maintain.

**Costs**
- The shared database no longer has tables for the other slices; they must be added back when those slices are built.
- `status`, `find_plan_year_by_year` and `spending_categories` were removed on judgement, not on a design-doc statement.

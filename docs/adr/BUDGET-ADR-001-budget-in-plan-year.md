# BUDGET-ADR-001: A new budget is stored in the plan year that contains its whole period

| Field | Value |
|---|---|
| Status | Proposed (needs team confirmation) |
| Date | 2026-11-17 |
| Decided by | Nathan Bui |
| Type | Decision |
| Reason given by the user | No |

## Original (Checkpoint 1)
ADR-003 in Checkpoint 1 links budgets to plan years, but leaves open whether a budget's period must lie inside its plan year. The budget slice's A2 suite listed this as out of scope because there was no agreed expected value.

## New
The Budget setup page creates a budget for the plan year the dashboard link names (`year`). The budget's start and end dates default to that plan year's dates, and the API rejects (422) a period that does not lie inside it. `JsonBudgetRepository` stores the budget under the plan year that contains its whole period. `sql/schema.sql` already requires a `plan_year_id` on every `category_budgets` row, so a budget cannot exist without a plan year.

## Context: the user's reason
Not stated by the user. The page needed one answer to be built; this record makes the choice visible so the team can confirm or change it.

## Consequences (an assessment, not the user's words)
**Benefits**
- The dashboard, which lists budgets per plan year, always shows a new budget in the year the user was looking at.
- Matches the database: every budget has exactly one plan year.

**Costs**
- A budget cannot span two plan years (for example a grace period that runs into the next year).
- Other related choices made with the page:
  - Budget writes go to `data/accounts.json` only (`CAREWISE_BACKEND=json`). In PostgreSQL mode the write endpoints answer 501 until a PostgreSQL budget repository is built, and running the sync script overwrites budgets created in JSON.
  - Stored alert history is not built: the page shows the `threshold_reached` / `exceeded` flags like the dashboard (DASH-ADR-002).
  - An unknown account answers 403, like a stranger's account (T40), while the dashboard answers 404.

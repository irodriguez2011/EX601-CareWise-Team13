# DASH-ADR-012: Keep the four extra controller view methods

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-01 |
| Decided by | The user, with Claude Code |
| Type | Decision |
| Reason given by the user | No |

## Original (Checkpoint 1)
Checkpoint 1 Section 6.3 lists `open_dashboard`, `view_balance`, `view_history`, `view_deadline_notice` and `view_budgets` on `DashboardController`. The API calls only `open_dashboard`.

## New
Keep all five.

## Context: the user's reason
Not stated by the user.

## Consequences (an assessment, not the user's words)
**Benefits**
- Matches the documented signatures.
- A front end can request one block of the page at a time.

**Costs**
- Four methods are used only by tests today.

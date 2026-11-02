# DASH-ADR-001: Checkpoint 1 is the source of truth; lim_a1_v3 supplies scope only

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-01 |
| Decided by | The user, with Claude Code |
| Type | Decision |
| Reason given by the user | No |

## Original (Checkpoint 1)
Two design docs exist. `lim_a1_v3.pdf` (Oct 15) is the dashboard-only slice: user ids are `int`, `DeadlineNotification.evaluate(as_of)`, `find_account(user_id)`, spent and remaining stored on `PlanYear`, separate `show_balance` and `show_balance_used`, and `User.view_*` methods. Checkpoint 1 (Oct 16) is the merged team document: string ids, `evaluate(plan_year, amount_remaining, as_of)`, spent and remaining derived from transactions (ADR-003 in the PDF), one `show_balance`, no `User.view_*` methods, and the dashboard also lists category budgets.

## New
The code follows Checkpoint 1 wherever the two documents disagree. `lim_a1_v3.pdf` is used only for scope and requirements (what the dashboard slice must show).

## Context: the user's reason
Not stated by the user.

## Consequences (an assessment, not the user's words)
**Benefits**
- One set of signatures to check the code against.
- Checkpoint 1 already records how the three slices were reconciled.

**Costs**
- Anything only `lim_a1_v3.pdf` specifies (for example `int` ids) is not implemented; that PDF is out of date in those places.

# DASH-ADR-016: Remaining is never negative; refunds reduce spent; overspending shows a notice

| Field | Value |
|---|---|
| Status | Accepted (budget and products slices to review: it changes their "left" figures) |
| Date | 2026-11-17 |
| Decided by | Serena Lim |
| Type | Decision |
| Reason given by the user | Yes |

## Original (Checkpoint 1 and the A2 test design)
- **Gap G1.** CP1 FR-01/FR-02 and the dashboard A2 never said what to show when spending is above a plan year's total. Tests T10 and H-T4 were skipped for that reason. The plan-year balance already showed $0 remaining (the D2 fix), with nothing else.
- **Gap G2.** Nothing defined refunds. The JSON loader rejected every `CREDIT` transaction, and a negative spent amount raised an error. Test T6 was skipped.
- **Budgets.** `CategoryBudget.calculate_remaining` returned a negative number when a budget was exceeded, e.g. "$850 of $500 · -$350 left". That conflicted with the dashboard balance rule, where remaining is never below $0.

## New
1. **Remaining is never negative, anywhere.** Overspending shows **$0 left**:
   - the plan-year balance (`PlanYear.calculate_remaining`, unchanged);
   - **category budgets** (`CategoryBudget.calculate_remaining`, changed). Whether a budget went over is still shown by the "Budget exceeded" flag (`is_exceeded`).
2. **G1, over the limit.** When a plan year's spending is above its total, the dashboard shows a message **below the deadline / grace-period notice**: "You have spent over $0.01 of the 2026 allowable FSA total. Please check your account."
   - The amount is spent − total (`PlanYear.over_limit_amount`).
   - The year is the plan year shown, or the year in its grace period.
   - The API sends `over_limit_notices` (a list), and each history row gets an `over_limit` flag.
3. **G2, refunds.** An FDX `CREDIT` transaction is a refund. It is read as a negative amount and reduces spent. Net spent is never below $0 (`PlanYear.calculate_spent`, `CategoryBudget.calculate_amount_spent`).
   - `BudgetService.evaluate_budget` still rejects a negative spent amount passed in directly (budget test T26).

## Context: the user's reason
- "if I over spent the expectation is we show remain 0 not negative"
- "G1, over the limit: for this, can we include the alert message below the grace period limitation message. 'You have spent over $0.01 of the <year> allowable FSA total. Please check you account.'"
- "for budget, please update to now show negative remaining, if over spent, say $0 left. please include this in the adr and pr note as decision made due to conflict with dashboard balance rules."

The budget change is a decision made **because the budget rows conflicted with the dashboard balance rule**: the same page showed $0 left for the year and a negative amount for a budget.

## Consequences (an assessment, not the user's words)
**Benefits**
- The dashboard, Budget setup and Products all show "left" the same way, and none of them shows a negative amount.
- The three skipped dashboard tests (T6, T10, H-T4) now have expected values and pass. `pytest` reports 0 skipped.
- A real account with refunds can be loaded instead of being refused.

**Costs**
- The budget slice's T25 now expects $0.00 left at $400.01 spent on a $400 budget (it was −$0.01).
- **Products (ADR-0003).** "Left after plan" = remaining − planned. For a budget that is already exceeded, it now starts from $0. Example: $450 spent on $400 with $8.99 planned gives −$8.99, where it used to give −$58.99. The amount already overspent no longer shows in that figure; the "Budget exceeded" flag still shows it.
- **PostgreSQL** still forbids negative amounts (`sql/schema.sql`, `transactions.amount CHECK (amount >= 0)`). Refunds work in JSON mode only. Storing them in PostgreSQL needs a schema change, which has not been made.
- The JSON export writes a negative amount back as `CREDIT` with a positive amount.

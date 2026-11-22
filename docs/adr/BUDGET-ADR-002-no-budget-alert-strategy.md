# BUDGET-ADR-002: Do Not Introduce a Budget Alert Strategy Yet

> Previously named ADR-001 in `docs/Budget.MD`. Renamed BUDGET-ADR-002 on 2026-11-21 when it was moved into `docs/adr`, because BUDGET-ADR-001 was already used for the plan-year decision ([BUDGET-ADR-001](BUDGET-ADR-001-budget-in-plan-year.md)).

Status: Accepted

Date: 2026-10-03

**Principle in focus:** Open/Closed

**Decision path:** Restraint

## Context (the situation and the forces)
The CareWise budgeting feature needs to determine when an FSA account holder is approaching their spending category budget. The `SpendingBudget` class already contains the budget amount and alert threshold needed to make this calculation.

I considered applying the Open/Closed Principle by creating a `BudgetAlertStrategy` interface with different implementations for calculating budget alerts. This would allow new alert calculation methods to be added later without modifying existing code. However, the current requirements only include one threshold-based calculation. Introducing an interface now would add unnecessary classes and complexity without solving an actual requirement.

## Decision (what you chose)
Do not introduce a `BudgetAlertStrategy` interface yet. Keep the threshold evaluation inside `SpendingBudget` since it already contains the information needed to determine whether the configured threshold has been reached. This follows the GRASP Information Expert principle and keeps the design simple.

If CareWise later supports different budget alert calculation methods, revisit this decision and introduce a strategy interface when there is a real need for multiple implementations.

## Consequences (what it buys and what it costs)
+ The design stays simple and easier to understand without unnecessary abstractions.
+ Threshold evaluation remains inside `SpendingBudget`, which already owns the budget amount and alert threshold.
+ There are fewer classes and interfaces to maintain while the feature only requires one calculation method.
- If multiple budget alert calculation rules are introduced later, `SpendingBudget` may need to be refactored to support a strategy abstraction.
- The design may need to change in the future if new requirements introduce different ways of evaluating budget alerts.

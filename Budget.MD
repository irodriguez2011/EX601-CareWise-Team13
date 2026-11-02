


# Set and Monitor FSA Spending Category Budgets
- User creates a spending budget for a healthcare spending category so they can plan how much of their FSA funds to use for that category (R1)
- User views how much they have spent and how much remains in a category budget so they can monitor their spending (R2)
- User updates a category budget and its alert threshold so they can adjust their spending plan when their needs change (R3)
- User receives an alert when spending reaches the configured threshold of a category budget so they know when they are approaching their planned limit (R4)
- User sees when a category budget has been exceeded so they can adjust their future spending (R5)

### Rules / invariants
- A budget amount must be greater than $0. (R1)
- An alert threshold must be greater than 0% and no greater than 100%. (R3, R4)
- A transaction only counts toward a budget when it belongs to the same FSA account, spending category, and budget period. (R2, R4, R5)
- The calculated amount spent cannot be manually edited by the user. It must be based on the transactions associated with the budget. (R2)
- A user can only create or modify a budget for an FSA account they are authorized to manage. (R1, R3)

### Out of scope
Connecting an FSA account through Plaid or another banking service, automatically categorizing transactions with AI, determining whether products or services are HSA/FSA eligible, the AI chatbot, managing authorized family members, processing contributions or reimbursements, and FSA administrator functionality.


## ADR:
ADR-001: Do Not Introduce a Budget Alert Strategy Yet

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
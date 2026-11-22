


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

Design decisions for this slice: [`adr/BUDGET-ADR-001`](adr/BUDGET-ADR-001-budget-in-plan-year.md) (budget stored in its plan year) and [`adr/BUDGET-ADR-002`](adr/BUDGET-ADR-002-no-budget-alert-strategy.md) (no budget alert strategy yet; previously ADR-001 in this file).

# Products page (frontend)

Owner: Isamar Rodriguez. Checkpoint 1 Screen 3, MVP requirements FR-11, FR-14 and FR-15.
Design decisions: [ADR-0003](../0003-show-budget-fit-as-a-derived-flag.md).

## What the page does

Every view of the page is for **one budget**. That's what Checkpoint 1 agreed (FR-11: "products page opened from that budget"), because the budget decides:

- **which products** are shown: the FSA-eligible products in the budget's category;
- **the numbers** in the header: Budget, Spent, Remaining, Planned;
- **where "Add to budget" saves** the planned purchase.

| User action | What happens |
|---|---|
| Clicks **Products** in the menu | The page opens the user's **first budget** (sorted by category name) and puts it in the address bar. |
| Opens a link with `?account_id=…&budget_id=…` | The page opens **that budget**. |
| Chooses another budget in the **Budget** picker | The products, numbers and plan switch to that budget. The address bar updates, so a reload or shared link reopens it. |
| Changes a quantity (− / +) | It never goes below 1. A hint says "Fits what is left" or "Over plan by $X". |
| Clicks **Add to budget** / **Add more** | The product is added to the chosen budget's plan. Adding a product that's already there increases its quantity, and a message says so. |
| Has no budgets this plan year | A message links to Budget setup instead. |
| Opens another user's budget (edited URL) | "You don't have access to this budget." The picker shows "Choose a budget". |

**Left after plan** = Remaining − Total planned. It's never stored and never changes "Remaining" on the dashboard (ADR-0003). It can go negative; planning past the budget is shown, not blocked.

Not in the MVP: keyword search (FR-12), category filter chips (FR-13), changing or removing a planned purchase (FR-16).

## URLs

```
/products?user_id=u00122344                                            first budget
/products?user_id=u00122344&account_id=FSA001&budget_id=b-fsa001-dental  a specific budget
```

`user_id` and `as_of` are the same test-only parameters the dashboard uses: there's no login in the MVP.

## Backend endpoints used

All in `backend/carewise/products/api.py`. Money is sent as exact text (`"42.03"`), never as a float.

| Call | Purpose |
|---|---|
| `GET /api/products/budgets?user_id=[&as_of=]` | The budget picker: budgets of the current plan year in the user's own accounts. |
| `GET /api/products/page?user_id=&account_id=&budget_id=` | One budget's header, products and plan. 403 if the account isn't the user's, 404 if not found. |
| `POST /api/products/planned-purchases` | Add a product: JSON `{user_id, account_id, budget_id, product_id, quantity}`. 400 if a rule refuses it. |

Planned purchases are kept in memory while the API runs (MVP), so they're lost when the backend restarts.

## Files

| File | What it is |
|---|---|
| `src/components/products/ProductsPage.jsx` | The page: loads the budget list and the chosen budget, handles add. |
| `src/components/products/BudgetPicker.jsx` | The Budget dropdown. Names the account when the user has budgets in more than one. |
| `src/components/products/BudgetSummary.jsx` | Header: Budget, Spent, Remaining, Planned, and the spent/planned bar. |
| `src/components/products/ProductCard.jsx` | One product: price, eligible badge, quantity stepper, Add button, fit hint. |
| `src/components/products/PlanPanel.jsx` | Planned purchases, total planned, Left after plan. |
| `src/components/products/money.js`, `products.css` | Money formatting and the page's styles (only `products-*` classes). |
| `src/api/productsApi.js` | The three API calls. |

## Tests

`cd frontend && npm test`. Products tests are in `fe_test/ProductsPage.test.jsx` (page and budget picker behavior) and `fe_test/productsApi.test.js`.

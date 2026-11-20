# Products page (frontend)

Owner: Isamar Rodriguez. Checkpoint 1 Screen 3, MVP requirements FR-11, FR-14 and FR-15, plus FR-16 (change or remove; R5 in `docs/BrowseProducts.MD`) added after the MVP.
Design decisions: [ADR-0003](../docs/adr/PRODUCTS-ADR-0003-show-budget-fit-as-a-derived-flag.md), [ADR-0004](../docs/adr/PRODUCTS-ADR-0004-product-photos-and-store-links.md) (photos and store link).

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
| Looks at a product | A photo of the product type (free Unsplash photo, credited in `src/assets/products/CREDITS.md`) and **Find on FSA Store ↗**, which opens an FSA Store search for that product in a new tab. Photos show the type, not the exact item, and FSA Store's prices may differ from the planning estimate. |
| Picks a past year in **Past years** | That year's budget for the same category opens, view-only: no quantity box, Remove or ×. |
| Changes the quantity of a product **not in the plan** (− / type / +) | It never goes below 1. A hint says "Fits what is left" or "Over plan by $X". |
| Clicks **Add to budget** | The product is added to the chosen budget's plan with that quantity, and a message says so. |
| Looks at a product **already in the plan** | Its card looks like every other card (quantity box, **+ Add to budget**, fit hint) plus "✓ In your plan × n". Adding adds that many on top, with no message. Setting an exact number or removing is done in Planned purchases. |
| Changes a quantity in **Planned purchases** | Each row's box is the planned quantity: +/− save at once, a typed number saves on Enter or when leaving the box. No message: the new number is the feedback. If the save fails, the old number comes back and the error shows on that row. |
| Clicks **×** on a Planned purchases row | The product leaves the plan and its card goes back to "Add to budget". |
| Has no budgets this plan year | A message links to Budget setup instead. |
| Opens another user's budget (edited URL) | "You don't have access to this budget." The picker shows "Choose a budget". |

**Rules the backend enforces** (each refusal shows its message on the card or plan row; ADR-0003 "Planning rules the API enforces"):
- a budget only plans products of its own category;
- a plan year that has ended can be viewed but not changed;
- at most 99 of one product (the quantity box stops at 99).

**Left after plan** = Remaining − Total planned. It's never stored and never changes "Remaining" on the dashboard (ADR-0003). It can go negative; planning past the budget is shown, not blocked.

Not built yet: keyword search (FR-12), category filter chips (FR-13).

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
| `GET /api/products/budgets?user_id=[&as_of=]` | The budget picker and Past years row: budgets of the current plan year and up to 3 earlier years in the user's own accounts, each with `current: true/false`. |
| `GET /api/products/page?user_id=&account_id=&budget_id=` | One budget's header, products and plan. 403 if the account isn't the user's, 404 if not found. |
| `POST /api/products/planned-purchases` | Add a product: JSON `{user_id, account_id, budget_id, product_id, quantity[, as_of]}`. 400 if a rule refuses it (not eligible, other category, closed year, over 99). |
| `PUT /api/products/planned-purchases/{product_id}` | Set a planned product's quantity: JSON `{user_id, account_id, budget_id, quantity[, as_of]}`. 400 below 1 or above 99 or a closed year, 404 if not in the plan. |
| `DELETE /api/products/planned-purchases/{product_id}?user_id=&account_id=&budget_id=[&as_of=]` | Remove a product from the plan. 400 for a closed year, 404 if not in the plan. |

Planned purchases are kept in memory while the API runs (MVP), so they're lost when the backend restarts.

## Files

| File | What it is |
|---|---|
| `src/components/products/ProductsPage.jsx` | The page: loads the budget list and the chosen budget, the Past years row, and add / change / remove. |
| `src/components/products/BudgetPicker.jsx` | The Budget dropdown. Names the account when the user has budgets in more than one. |
| `src/components/products/BudgetSummary.jsx` | Header: Budget, Spent, Remaining, Planned, and the spent/planned bar. |
| `src/components/products/ProductCard.jsx` | One product: price, eligible badge, quantity box, Add to budget, fit hint; "In your plan × n" when it is planned. |
| `src/components/products/productMedia.js` | Finds a product's photo; builds the FSA Store search link. |
| `src/assets/products/` | One photo per FSA-eligible product (`<product_id>.jpg`) and `CREDITS.md`. |
| `src/components/products/QuantityStepper.jsx` | − / typed number / +, never below 1. |
| `src/components/products/PlanPanel.jsx` | Planned purchases (the cart): quantity box and × per row, total planned, Left after plan. |
| `src/components/products/money.js`, `products.css` | Money formatting and the page's styles (only `products-*` classes). |
| `src/api/productsApi.js` | The five API calls. |

## Tests

`cd frontend && npm test`. Products tests are in `fe_test/ProductsPage.test.jsx` (page and budget picker behavior) and `fe_test/productsApi.test.js`.

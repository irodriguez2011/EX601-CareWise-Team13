# CareWise: dashboard slice

FSA balance dashboard (Screen 1). Requirements:
- User views their FSA account balance (total, spent, remaining) and its history
  (current plan year plus up to 3 earlier plan years).
- FSA annual deadline notification, including an approved grace period
  (e.g. "$500 will expire in 30 days on Dec 31, 2026.").

The slice also shows the category budgets with their alert flags. Built from
Checkpoint 1 (EX601 Team 13); the PDF is the design guide for names, signatures
and rules. Every place this code differs from it is listed in
[Changes from Checkpoint 1](#changes-from-checkpoint-1), and each decision has
its own record in [`adr/`](adr/README.md). How the slice got to this design is in
[History](#history).

## Current design (as of 2026-11-21)
* **Backend** (Python, FastAPI): `DashboardController.open_dashboard` returns the
  plan year and its dates, balance (total, spent, remaining; spent and remaining
  derived from transactions, remaining never below $0), up to 3 earlier years,
  the deadline notice, over-limit notices, the category budgets with read-only
  `threshold_reached` / `exceeded` flags, the transactions of the year (date,
  amount, category) for the spending chart, and the account owner's name.
* **Deadline notice**: shown in the last 90 days; annual deadline first, the grace
  period end only after the annual deadline has passed (DASH-ADR-010). One
  sentence: "$1,171 will expire in 76 days on Dec 31, 2026."; during a grace
  period: "$600 will expire on Mar 31, 2027 after 80 days grace period ends."
  (DASH-ADR-017).
* **Frontend** (React, `frontend/`): top bar with theme switch (light/dark),
  sidebar, "Welcome back, <first name>!", deadline and over-limit notices, a
  spending card (Spent and Remaining on the same chart), the Spent/Remaining
  donut by category, read-only category budgets with an Edit link to Budget
  setup and a Spent/Remaining switch kept in sync with the donut, and the
  past-years selector. Details: [`frontend/Dashboard_FE.md`](../frontend/Dashboard_FE.md).
* **Data**: PostgreSQL schema and dummy data in `sql/`, exported to a cached JSON
  copy in the FDX layout (`data/*.json`), which the API reads by default.

## Setup (macOS, VS Code)
```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pytest                                   # no database server needed (uses data/*.json)
uvicorn carewise.presentation.api:app --reload --app-dir backend
```
Try http://127.0.0.1:8000/docs, or
`/api/accounts?user_id=u00122344` then
`/api/dashboard?user_id=u00122344&account_id=FSA001&as_of=2026-10-16`.

## Layers (Checkpoint 1, Section 6.2)
| Folder | Contents |
|---|---|
| `backend/carewise/domain/` | `models.py` entities and rules (incl. `User`), `repositories.py` abstract interfaces, `spending_service.py` |
| `backend/carewise/data/` | `postgres_repositories.py` (all SQL), `json_repositories.py` (cached JSON), `json_export.py`, `database.py` (`DatabaseConnection`, `PsycopgConnection`), `mapping.py` (documents to domain objects, and the FDX layout) |
| `backend/carewise/presentation/` | `dashboard_controller.py`, `dashboard_view.py` (JSON view model), `api.py` (wiring + HTTP) |
| `sql/` | `schema.sql` (tables of the dashboard slice), `account.sql` (dummy data) |
| `data/` | `accounts.json`, `transactions.json`: generated cache in the FDX layout, do not edit by hand |
| `scripts/` | `sync_postgres_to_json.py` |
| `adr/` | one decision record per change from Checkpoint 1 |
| `backend/tests/dashboard/` | see below |

## Data: PostgreSQL -> JSON
PostgreSQL is the local-dev database (same engine as production). `sql/schema.sql`
and `sql/account.sql` build it. The API reads the JSON cache by default.
```bash
createdb carewise && psql carewise -f sql/schema.sql -f sql/account.sql
python scripts/sync_postgres_to_json.py --dsn postgresql://localhost/carewise   # refresh data/*.json
CAREWISE_BACKEND=postgres CAREWISE_DATABASE_URL=postgresql://localhost/carewise \
  uvicorn carewise.presentation.api:app --app-dir backend                           # API straight from Postgres
```
Re-run the sync whenever `account.sql` changes. `data/*.json` follows the FDX
layout (see below); with `CAREWISE_TEST_DSN` set, a test fails if the committed
files are out of date.

## Dummy users (pick any in `/api/accounts`)
User ids are `u` followed by 8 digits, never a name.

One FSA account per user; every year has budgets in 3-7 categories (the Budget setup page shows the same ones).

| User | Id | Account | Active year(s) | History | Scenario | Open |
|---|---|---|---|---|---|---|
| Maria Santos | `u00122344` | `FSA001` `****4821` | 2026 | 2023-2025 | 1. Regular 2026 account: "$1,171 will expire in 76 days on Dec 31, 2026.", 3 budgets (Dental, Vision, Rx; add more on the Budget page) | `/?user_id=u00122344&as_of=2026-10-16` |
| Alex Rivera | `u00563201` | `FSA007` `****6127` | 2027, and 2026 in its grace period | 2023-2025 | 2. January 2027 using 2026 grace-period money ($600 left until Mar 31, 2027) | `/?user_id=u00563201&as_of=2027-01-10` |
| Linda Chen | `u00456781` | `FSA005` `****3318` | 2026 | 2023-2025 | 3. Overspent 2026 ($1,000 of $800): $0 remaining, "You have spent over $200 of the 2026 allowable FSA total", Dental budget exceeded at $0 left | `/?user_id=u00456781&as_of=2026-10-16` |
| John Doe | `u00847265` | `FSA009` `****8853` | 2026 | none (joined in 2026) | 4. New 2026 account with no history | `/?user_id=u00847265&as_of=2026-10-16` |

## Tests
`backend/tests/dashboard/test_a2_slice.py` is the main suite (CFG paths, boundary,
edge, black box and white box, plus the budget rules). `test_api.py` is the JSON
the React page gets, `test_schema.py` the SQL constraints.
* `pytest` runs on the committed JSON cache and in-memory fakes. No server.
* `CAREWISE_TEST_DSN=postgresql://localhost/carewise pytest` also runs every
  controller test against PostgreSQL, plus `test_schema.py` and the
  database-to-JSON tests. Each test gets a throwaway schema loaded from the two
  SQL files; the database in the DSN is not changed.
* `pytest -m "not assumption"` skips tests that pin choices the PDF leaves open.

## Frontend
The React dashboard (Screen 1) is in [`frontend/`](../frontend/Dashboard_FE.md); its tests are in
`frontend/fe_test/`. API errors are logged to `logs/api.log` (DASH-ADR-015).

## Not built yet
Login and real FSA account linking (out of scope, Checkpoint 1 Section 1.3).
Budget setup (Nathan) and the Products page (Isamar) are built in their own
slices; the dashboard links to Budget setup for every budget change.

---

## Changes from Checkpoint 1

Checkpoint 1 (`Checkpoint_1_EX601-CareWise-Team13.docx.pdf`) is the source of
truth. This section lists where the code **differs** from it, so the PDF can be
updated or the code changed. Everything not listed here follows the PDF
(layers; `PlanYear`, `GracePeriod`, `FSAAccount`, `DeadlineNotification`;
`FSARepository` and `TransactionRepository` as abstract classes; the 3-year
history limit; the 90-day notice window; spent and remaining derived from
transactions).

Type: **Added** = in the code, not in the PDF. **Removed** = in an earlier
version of the code or in the PDF, not in the code now. **Changed** = both
have it, but differently. **Decision** = a choice the PDF leaves open.

| # | Area | Checkpoint 1 says | This code | Type | ADR |
|---|---|---|---|---|---|
| 1 | Source of truth | Checkpoint 1 merges the three slices; `lim_a1_v3.pdf` is the earlier dashboard-only doc (int ids, `evaluate(as_of)`, stored spent/remaining, `show_balance_used`) | Follows Checkpoint 1; `lim_a1_v3.pdf` is used for scope and requirements only | Decision | [001](adr/DASH-ADR-001-source-of-truth.md) |
| 2 | Alerts | Dashboard lists budgets with alerts (FR-05, FR-09, FR-10); `BudgetAlert` is stored (Nathan's slice) | Deadline notice (FR-03, FR-04) plus read-only `threshold_reached` / `exceeded` flags. Nothing creates or stores alerts | Decision | [002](adr/DASH-ADR-002-alerts-scope.md) |
| 3 | Other slices' code | Budget editing (`update_budget`), stored `BudgetAlert` and the products entities belong to Nathan's and Isamar's slices | Removed tables `budget_alerts`, `eligible_products`, `planned_purchases`; `CategoryBudget.update_budget()`; `CategoryBudget.status`; `FSAAccount.find_plan_year_by_year()`; `spending_categories` in the JSON cache. Constructor validation (Rules 1 and 2) stays | Removed | [003](adr/DASH-ADR-003-remove-other-slice-code.md) |
| 4 | Database | `PostgresFSARepository` + `DatabaseConnection`, cached JSON copy (Sections 6.2, 10) | Same. The SQLite stand-in used by the tests was removed; PostgreSQL is the local-dev database; `psycopg` is in `requirements.txt` | Removed | [004](adr/DASH-ADR-004-postgres-local-dev.md) |
| 5 | Tests | Pytest for domain and backend (Section 10) | `pytest` runs on the JSON cache and fakes with no server; PostgreSQL tests run when `CAREWISE_TEST_DSN` is set | Decision | [005](adr/DASH-ADR-005-test-strategy.md) |
| 6 | Seed data file | Not named | `sql/account.sql` | Decision | [006](adr/DASH-ADR-006-seed-file-name.md) |
| 7 | HTTP API | Section 10 plans a React front end; no API or view model is described | FastAPI app (`api.py`, with CORS for `http://localhost:5173`) and `DashboardViewModel` (`dashboard_view.py`) | Added | [007](adr/DASH-ADR-007-keep-api-layer.md) |
| 8 | `User` | `User` entity with name, UserID, username, email and `get_accounts()` | `User` class with those four fields and `get_accounts()`; `FSARepository.find_user(user_id)` added (not in the PDF's repository signatures) | Added | [008](adr/DASH-ADR-008-user-class.md) |
| 9 | User id | Section 6.3: ids are `str` ("team to confirm"); no format is given | `u` + 8 digits (`u00122344`), never based on a name (the dummy data used `u-maria` before) | Changed | [009](adr/DASH-ADR-009-user-id-format.md) |
| 10 | Deadline with a grace period | FR-04: use the grace period end as the deadline during an approved grace period | Annual (plan-year) deadline first; the grace period end only after the annual deadline has passed and an approved grace period is active | Decision | [010](adr/DASH-ADR-010-deadline-then-grace.md) |
| 11 | Grace period length | Domain model: `lengthDays (90)`; risk table: accept configurable dates | Any start and end date is accepted; 90 days appears only in the dummy data | Decision | [011](adr/DASH-ADR-011-grace-period-configurable.md) |
| 12 | Controller methods | Section 6.3 lists `open_dashboard`, `view_balance`, `view_history`, `view_deadline_notice`, `view_budgets` | All five exist; the API only calls `open_dashboard` | Decision | [012](adr/DASH-ADR-012-keep-controller-methods.md) |
| 13 | JSON cache | "Cached JSON file" (Section 6.2; ADR-001 in `lim_a1_v3.pdf`); no layout given | FDX (Financial Data Exchange) layout, field names unverified; no live FDX call | Changed | [013](adr/DASH-ADR-013-json-follows-fdx.md) |
| 14 | Shared domain | Section 6.2: one set of entities and repository interfaces shared by all three slices | One `CategoryBudget`, `SpendingCategory`, `Transaction` and `FSAAccount` in `domain/models.py`; `BudgetRepository`/`AlertRepository` in `domain/repositories.py`; `plan_years.year_number` renamed `year`; `update_budget` back on `CategoryBudget` | Changed | [014](adr/DASH-ADR-014-one-shared-domain.md) |
| 15 | Error logging | Not described | Frontend error log + Retry; backend writes 4xx/5xx to `logs/api.log` | Added | [015](adr/DASH-ADR-015-error-log.md) |
| 16 | Refunds and overspending | FR-01: remaining = total - spent; refunds and overspending not described | Remaining is never negative (budgets too, "$0 left"); a refund (`CREDIT`) reduces spent; overspending shows "You have spent over $X of the YYYY allowable FSA total. Please check your account." | Decision | [016](adr/DASH-ADR-016-refunds-and-overspending.md) |
| 17 | Deadline notice wording | Screen 1 wireframe: "$500 expires in 30 days. Deadline Dec 31, 2026."; FR-03 example: "$500 remaining will expire on Dec 30, 2026" | One sentence: "$1,171 will expire in 76 days on Dec 31, 2026."; in a grace period: "$600 will expire on Mar 31, 2027 after 80 days grace period ends."; the separate grace-period balance line was removed | Changed | [017](adr/DASH-ADR-017-deadline-notice-wording.md) |

Smaller differences that were found but **not** decided in this review (the code
already behaved this way):

* `FSAAccount.get_history(limit=3)` also takes an `as_of` argument (PDF: only `limit`).
* `DatabaseConnection` also has `fetch_all()`, and `opened()` wraps connect/close (PDF: only `connect()` / `close()`).
* The deadline message first followed the Screen 1 wireframe, "$500 expires in 30 days. Deadline Dec 31, 2026.". It is now one sentence, "$500 will expire in 30 days on Dec 31, 2026." (DASH-ADR-017).
* About 10 tests are marked `assumption`: they pin choices the PDF leaves open and should be confirmed with the team.

### FDX layout of `data/*.json`

**All FDX field names below are unverified.** The public FDX documents (4.6)
confirm only the envelope: an `accounts` array whose items are keyed by account
type, and the endpoints `/fdx/v4/accounts` and
`/fdx/v4/accounts/{accountId}/transactions`. The field names inside come from
common FDX usage and must be checked against the specification (free
registration at financialdataexchange.org) before a real feed is connected. FDX
has no public FSA account type, so the FSA is filed under `depositAccount`.
No FDX endpoint is called.

| CareWise value | JSON location | Note |
|---|---|---|
| `account_id` | `accounts[].depositAccount.accountId` | |
| `account_number` | `accounts[].depositAccount.accountNumberDisplay` | |
| `account_status` active / closed | `accounts[].depositAccount.status` OPEN / CLOSED | other values are rejected |
| currency | `accounts[].depositAccount.currency.currencyCode` | always `USD`, not read back |
| `user_id`, plan years, grace period, budgets | `accounts[].depositAccount.carewise.*` (camelCase) | no FDX field for these |
| users | `carewise.users[]` (top level) | not part of an FDX accounts response |
| transaction id, account, description | `transactions[].depositTransaction.transactionId / accountId / description` | |
| `transaction_date` | `...postedTimestamp` (`2026-01-01T00:00:00Z`) | date or timestamp is read |
| `amount` | `...amount` as text (`"19.99"`) | FDX amounts are numbers; a number is also read, text is written so money never becomes a float |
| spending category | `...carewise.categoryId` | |
| debit / credit | `...debitCreditMemo` = `DEBIT` or `CREDIT` | `CREDIT` is a refund: read as a negative amount that reduces spent (net spent never below 0, DASH-ADR-016) |
| balances | not stored | spent and remaining are derived from transactions (ADR-003 in the PDF) |
| paging | not included | |

---

## History
How the dashboard slice came to this design. Dates are merge dates on `main`.

| Date | PR | What changed |
|---|---|---|
| 2026-10-03 | (design) | The dashboard-only design (`lim_a1_v3.pdf`) limits history to the current plan year and up to 3 earlier years; custom date ranges (MMDDYYYY to MMDDYYYY) were dropped to keep the dashboard controller focused on annual balances (its ADR-001). Data comes from the database through a cached JSON copy. |
| 2026-10-16 | #1 | First `Dashboard.MD`: the two requirements and that ADR. |
| 2026-11-02 | #11, #12 | Dashboard slice code (domain, data, presentation), SQL schema and seed data, ADRs (DASH-ADR-001 to 013) and `dashboard_update.md`. Tests trimmed to the A2 test design (`test_a2_slice.py`). |
| 2026-11-04 | #14 | Grace-period fix: a year in its grace period stays on the dashboard with its balance and deadline notice and is not listed in history until the grace period ends. Code moved to `backend/`, docs to `docs/`, CI workflow added. |
| 2026-11-16 | #15 | One shared domain model for dashboard, budget and products (DASH-ADR-014); `plan_years.year_number` renamed `year`. |
| 2026-11-16 | #16 | React dashboard front end (Screen 1) and API error logging (DASH-ADR-015). |
| 2026-11-17 | #21 | Dashboard budgets link to Budget setup (Edit). Remaining never negative, over-limit notice, refunds reduce spent (DASH-ADR-016). |
| 2026-11-17 | #22 | Dummy data trimmed to 4 personas, one FSA account each. Spent bar switches the donut to Spent. Deadline notice becomes one sentence (DASH-ADR-017). |
| 2026-11-19 | #23 | Budget/dashboard/products integration fixes (overspent display, account switching, past years locked on Budget setup). |
| 2026-11-19 | #24 | Grace-period money shown only in the deadline notice (new wording, grace balance line removed); "Welcome back, <first name>!"; Spent/Remaining switch on Category budgets. |
| 2026-11-20 | #26, #27 | UI redesign: design system, dark mode, top bar, spending card with a spending chart (API adds `plan_dates` and `transactions`); Spent and Remaining share the same chart. |
| 2026-11-21 | | `Dashboard.MD` and `dashboard_update.md` combined into this file. |

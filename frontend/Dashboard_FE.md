# CareWise dashboard: React frontend

Screen 1 (Dashboard) of CareWise, built from the team design
(`Checkpoint_1_EX601-CareWise-Team13.docx.pdf`), the dashboard slice design
(`lim_a1_v3.pdf`) and the Screen 1 wireframe. It reads the existing FastAPI backend
(`backend/carewise/presentation/api.py`) and does no balance or deadline calculation
itself: the numbers and the deadline text come from the backend domain.

## Requirements
Node.js 20+ and npm (tested with Node 26.13.1, npm 11.20.0). The backend from the repo root.

## Run
```bash
# terminal 1, repo root: the API on http://127.0.0.1:8000
uvicorn carewise.presentation.api:app --reload --app-dir backend

# terminal 2
cd frontend
npm install
npm run dev          # http://localhost:5173 (the port the backend's CORS allows)
```
Port 5173 is fixed (`strictPort`). If another Vite app already uses it, stop that app first.

Optional settings (copy `.env.example` to `.env`):
| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000` | where the FastAPI backend runs |
| `VITE_USER_ID` | `u00122344` | dummy user until login exists |

Demo dates: add `?as_of=YYYY-MM-DD` to the page URL to fix "today" on the backend.
* `?as_of=2026-10-16`: FSA001 shows "$1,171 will expire in 76 days on Dec 31, 2026."
* `?as_of=2027-01-10` with Alex Rivera (FSA007): "$600 will expire on Mar 31, 2027 after 80 days grace period ends." (money left from 2026; there is no separate grace-period line under the bars).

Test person: there is no login yet, so add `?user_id=...` to pick whose account loads.
Each person has exactly one FSA account.

| Person | Id | Account | Active year(s) | History | Scenario | Open |
|---|---|---|---|---|---|---|
| Maria Santos | `u00122344` | `FSA001` `****4821` | 2026 | 2023-2025 | 1. Regular 2026 account: "$1,171 will expire in 76 days on Dec 31, 2026.", 3 budgets (Dental, Vision, Rx; add more on the Budget page) | `/?user_id=u00122344&as_of=2026-10-16` |
| Alex Rivera | `u00563201` | `FSA007` `****6127` | 2027, and 2026 in its grace period | 2023-2025 | 2. January 2027 using 2026 grace-period money ($600 left until Mar 31, 2027) | `/?user_id=u00563201&as_of=2027-01-10` |
| Linda Chen | `u00456781` | `FSA005` `****3318` | 2026 | 2023-2025 | 3. Overspent 2026 ($1,000 of $800): $0 remaining, "You have spent over $200 of the 2026 allowable FSA total", Dental budget exceeded at $0 left | `/?user_id=u00456781&as_of=2026-10-16` |
| John Doe | `u00847265` | `FSA009` `****8853` | 2026 | none (joined in 2026) | 4. New 2026 account with no history | `/?user_id=u00847265&as_of=2026-10-16` |

## Test
```bash
npm test             # Vitest + React Testing Library, all tests in fe_test/
npm run build        # production build into dist/
```
The tests use responses captured from the real API (`fe_test/fixtures.js`) and a mocked
API, so no server is needed.

## Budget setup handoff
"+ Set up a budget" and the sidebar's "Budget setup" open `/budget-setup`. The button passes
`user_id`, `account_id` and the `year` being shown, which is what Checkpoint 1 starts that page with
(`BudgetController.show_setup_options(user_id, account_id)`). `user_id` and `as_of` are kept
when moving between pages.

The Budget setup page (`src/components/BudgetSetupPage.jsx`, budget slice) is the real page:
it reads `user_id`, `account_id` and `year` from the URL and saves through
`POST /api/budgets` and `PUT /api/budgets/{budget_id}` (`src/api/budgetApi.js`).

* Each dashboard budget has an **Edit** link that adds `budget_id`; the Budget setup page then
  opens that budget for editing (amount and alert threshold only, FR-07).
* **← Back to dashboard** carries `account_id`, so the dashboard reopens the same account. The
  dashboard only uses an `account_id` that is in the user's own account list; otherwise it opens
  the first account.
* The dashboard itself stays read-only (DASH-ADR-002): every change happens on Budget setup,
  and the dashboard shows the saved amount, threshold and recalculated flags on its next load.

Addresses are in `src/routes.js` (`budgetSetupHref`, `dashboardHref`).

## What the page shows
| Area | Requirement | Source field |
|---|---|---|
| Deadline notice above the dashboard (90-day window, annual deadline first, then grace end) | FR-03, FR-04, DASH-ADR-010 | `deadline_notice` |
| Over-limit notice right below it: "You have spent over $X of the YYYY allowable FSA total. Please check your account." | gap G1, DASH-ADR-016 | `over_limit_notices` |
| Spent and Total bars | FR-01 | `balance` |
| ~~Grace-period line~~ removed: grace-period money shows only in the deadline notice ("$600 will expire on Mar 31, 2027 after 80 days grace period ends.") | FR-04, DASH-ADR-017 | (`grace_balance` still sent, not shown) |
| "Welcome back, Maria!" below the subtitle (first name of whose account is shown) | demo clarity | `user.name` |
| Spent / Remaining tabs with a donut by category | FR-01 (balance type) | `balance`, `budgets[].spent/remaining` |
| Category budgets with threshold tick and alert / exceeded line (read-only) | FR-05, DASH-ADR-002 | `budgets[]` |
| Small Spent / Remaining switch under "Category budgets", in sync with the donut tabs (same setting) | FR-01 (balance type) | page state |
| Past years: current year + up to 3 earlier years | FR-02, ADR-001 | `plan_year`, `history[]` |
| Account selector | FR-01 | `/api/accounts` |
| Error message + Retry; errors logged | DASH-ADR-015 | HTTP status / `detail` |

**Not included (omitted in the design):** custom date ranges (ADR-001), creating, storing or
acknowledging alerts, editing budgets on the dashboard itself (Edit opens Budget setup), login,
account linking.

## Differences from the wireframe
* The account label is "FSA · ****4821": the provider name ("Aetna") is not in the API or database.
* The notice text is exactly the backend's: "$1,171 will expire in 76 days on Dec 31, 2026." (DASH-ADR-017).
* Category colours are the wireframe hues stepped darker to meet contrast on the dark
  surface; "Other" is neutral grey because the wireframe's indigo is hard to tell apart
  from Medical devices' purple.
* Each category budget has an "Edit" link (not in the wireframe) that opens it on Budget setup.
* When some spending or remaining money is outside every budget, the donut adds a grey
  "Not budgeted" segment so the ring adds up to the centre figure.

## Layout
```
src/routes.js               page addresses, dashboard <-> budget setup links
src/api/dashboardApi.js     fetch calls to /api/accounts and /api/dashboard, ApiError
src/utils/errorLog.js       error log + friendly messages (DASH-ADR-015)
src/utils/format.js         money format, category colours, limits
src/components/             Dashboard (page) and its parts
fe_test/                    all frontend tests, fixtures and setup
```

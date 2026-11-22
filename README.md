# ex601_carewise
A React and Python FSA budgeting app developed with AI-assisted software engineering practices.

CareWise helps a person with a Flexible Spending Account (FSA) split their yearly FSA money into
category budgets (Dental, Vision, Prescriptions, ...), watch what is spent and what is left before
the money expires, and plan eligible purchases against those budgets.

## Screenshots

### Dashboard
Budgets for the plan year, spending by category, and the "money will expire" deadline notice.

![Dashboard](docs/screenshots/dashboard.png)

### Budget setup
Create, edit or remove a category budget and its alert threshold for a plan year.

![Budget setup](docs/screenshots/budget-setup.png)

### Products
FSA-eligible products for a budget, whether each one fits the money left, and the planned purchases.

![Products](docs/screenshots/products.png)

### Dark mode
![Dashboard in dark mode](docs/screenshots/dashboard-dark.png)

## Features

- **Plan-year budgets**: split the year's FSA total into category budgets, each with an alert threshold.
- **Spent vs. remaining**: every budget shows what was spent and what is left; refunds and overspending are handled.
- **Deadline and grace-period notices**: how much money expires and when, including the grace period after year end.
- **Over-limit notice**: shown when spending goes past the yearly FSA total.
- **Budget setup**: create, update and delete budgets from the dashboard.
- **Eligible products**: search and filter FSA-eligible products by category, with photos and an FSA Store link.
- **Planned purchases**: add products with a quantity to a budget, change or remove them, and see the planned total
  (max quantity 99; closed past years are read-only).
- **Light and dark theme**.

## Tech Stack
- Frontend: React + Vite
- Backend: Python, FastAPI
- Data: JSON files in `data/` (PostgreSQL support is partial, see [Current gaps](#current-gaps))
- Data format: JSON follows the FDX (open banking) layout
- Tests: pytest (backend), Vitest + Testing Library (frontend)
- AI Integration: AI-assisted software engineering workflow, AI PR review on GitHub Actions

## Run locally

**You need:** Python 3.10 or newer (CI uses 3.12), and Node.js 20.19+ or 22.12+ (with npm).
Check with `python3 --version` and `node --version`. On a Mac, the built-in `python3` is often 3.9,
which fails to start the backend: install a newer one from [python.org](https://www.python.org/downloads/)
or with `brew install python`, then use that one (for example `python3.13`) in step 1.

No database is needed: the app reads and saves the JSON files in `data/` (`accounts.json`, `transactions.json`).

Run every command from the repository's top folder (the one with this README).

**1. Start the backend API** (FastAPI on http://127.0.0.1:8000)
```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn carewise.presentation.api:app --reload --app-dir backend
```

**2. Start the frontend** in a second terminal (React + Vite on http://localhost:5173)
```bash
cd frontend && npm install && npm run dev
```

**3. Open http://localhost:5173** in a browser. It opens the dashboard for Maria Santos, the first
demo user. To see a different user or scenario, use the links under [Demo users](#demo-users),
for example http://localhost:5173/?user_id=u00563201&as_of=2027-01-10.

Keep both terminals running. The frontend must use port 5173, the only address the API accepts.

Next time, only the last command of each step is needed (run `source .venv/bin/activate` first
in the backend terminal).

### Configuration
| Variable | Default | Meaning |
|---|---|---|
| `CAREWISE_DATA_DIR` | `./data` | folder with the JSON files |
| `CAREWISE_LOG_DIR` | `./logs` | folder for `api.log`, the API error log |

### Demo users
There is no login yet. Pick a user with `?user_id=` and fix "today" with `?as_of=`.
Add the path after `http://localhost:5173`.

| User | Scenario | Open |
|---|---|---|
| Maria Santos | Regular 2026 account, money expiring Dec 31 | `/?user_id=u00122344&as_of=2026-10-16` |
| Alex Rivera | January 2027, using 2026 grace-period money | `/?user_id=u00563201&as_of=2027-01-10` |
| Linda Chen | Overspent 2026, over-limit notice | `/?user_id=u00456781&as_of=2026-10-16` |
| John Doe | New 2026 account, no history | `/?user_id=u00847265&as_of=2026-10-16` |

## API
| Method | Path | Used by |
|---|---|---|
| GET | `/api/accounts` | account picker |
| GET | `/api/dashboard` | Dashboard |
| GET | `/api/budget-setup` | Budget setup |
| POST / PUT / DELETE | `/api/budgets`, `/api/budgets/{budget_id}` | Budget setup |
| GET | `/api/products/budgets`, `/api/products/page` | Products |
| POST / PUT / DELETE | `/api/products/planned-purchases`, `/api/products/planned-purchases/{product_id}` | Products |

## Project structure
```
backend/carewise/
  presentation/   FastAPI app and dashboard controller
  budget/         budget setup slice
  products/       products slice and catalog
  domain/         shared models and spending service
  data/           JSON and PostgreSQL repositories
backend/tests/    pytest suites (dashboard, budget, products)
frontend/src/     React pages and components
frontend/fe_test/ frontend tests
data/             JSON cache (FDX layout)
sql/              PostgreSQL schema and seed data
docs/             slice docs and architecture decision records
```

## Tests
```bash
pytest                       # backend, runs on the JSON cache, no server needed
cd frontend && npm test      # frontend
```
GitHub Actions runs the backend tests and an AI PR review summary on every pull request.

## Current gaps
These are known and not done yet.

- **PostgreSQL is view-only.** The app can read from PostgreSQL (`CAREWISE_BACKEND=postgres` with
  `CAREWISE_DATABASE_URL`, database built from `sql/`), and the pages show the same data as with JSON.
  Saving budgets (create, edit, delete) is not built for PostgreSQL yet, so the team runs on JSON.
- **No automated PostgreSQL tests.** The backend tests run on the JSON files only.
- **No login.** The user is picked with `?user_id=` (see [Demo users](#demo-users)).

## Docs
- Dashboard: [`docs/dashboard.md`](docs/dashboard.md), [`frontend/Dashboard_FE.md`](frontend/Dashboard_FE.md)
- Budget: [`docs/Budget.MD`](docs/Budget.MD)
- Products: [`docs/BrowseProducts.MD`](docs/BrowseProducts.MD), [`frontend/Products_FE.md`](frontend/Products_FE.md)
- Architecture decisions: [`docs/adr/`](docs/adr/README.md)

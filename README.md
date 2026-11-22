# ex601_carewise
A React and Python HSA budgeting app developed with AI-assisted software engineering practices


## Features

- **FSA Contribution & Limit Tracking**: Real-time tracking of personal and family contributions against annual IRS statutory caps.
- **Smart Expense Categorization**: Tag, filter, and categorize eligible medical, dental, and vision expenses.
- **Receipt & Documentation Vault**: Centralized storage to log and retain receipts for future tax-free reimbursements.
- **Forecasting & Growth Simulator**: Compound interest projections demonstrating long-term investment advantages of unspent HSA funds.
- **Interactive Financial Dashboard**: Visual analytics summarizing cash reserves, invested balances, and categorized spending.

## Tech Stack
- Frontend: React
- Backend: Python
- Database: PostgreSQL
- API: Fast API, open banking JSON format
- AI Integration: Assisted software engineering workflow
## Run the dashboard locally
```bash
# 1. backend API (FastAPI on http://127.0.0.1:8000)
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn carewise.presentation.api:app --reload --app-dir backend

# 2. frontend (React + Vite on http://localhost:5173), in a second terminal
cd frontend && npm install && npm run dev
```
Tests: `pytest` (backend) and `cd frontend && npm test` (frontend, tests in `frontend/fe_test/`).
Details: [`docs/dashboard_update.md`](docs/dashboard_update.md) and [`frontend/Dashboard_FE.md`](frontend/Dashboard_FE.md).
Products page: [`frontend/Products_FE.md`](frontend/Products_FE.md).

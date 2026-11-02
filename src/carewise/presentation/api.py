"""Composition root + HTTP API. The only place concrete classes are wired together.

CAREWISE_BACKEND=json      (default) read data/accounts.json and data/transactions.json
CAREWISE_BACKEND=postgres  read PostgreSQL; set CAREWISE_DATABASE_URL
CAREWISE_DATA_DIR          folder with the JSON cache (default: ./data)
"""
import os
from datetime import date
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from carewise.data.database import PsycopgConnection
from carewise.data.json_repositories import JsonFSARepository, JsonTransactionRepository
from carewise.data.postgres_repositories import PostgresFSARepository, PostgresTransactionRepository
from carewise.domain.models import AccountNotFoundError, BalanceType, PlanYearNotFoundError
from carewise.domain.repositories import FSARepository, TransactionRepository
from carewise.domain.spending_service import SpendingService

from .dashboard_controller import DashboardController
from .dashboard_view import DashboardViewModel

DEFAULT_DATA_DIR = Path(__file__).resolve().parents[3] / "data"


def build_repositories() -> tuple[FSARepository, TransactionRepository]:
    if os.environ.get("CAREWISE_BACKEND", "json") == "postgres":
        connection = PsycopgConnection(os.environ["CAREWISE_DATABASE_URL"])
        return PostgresFSARepository(connection), PostgresTransactionRepository(connection)
    data_dir = Path(os.environ.get("CAREWISE_DATA_DIR", DEFAULT_DATA_DIR))
    return (JsonFSARepository(data_dir / "accounts.json"),
            JsonTransactionRepository(data_dir / "transactions.json"))


accounts, transactions = build_repositories()
spending = SpendingService(transactions)

app = FastAPI(title="CareWise API")
app.add_middleware(  # lets a React dev server (Vite) call this API later
    CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/api/accounts")
def list_accounts(user_id: str):
    """The FSA accounts this user can select on the dashboard (FR-01)."""
    user = accounts.find_user(user_id)
    return [{"account_id": a.account_id, "account_number": a.account_number,
             "account_status": a.account_status}
            for a in (user.get_accounts() if user else [])]


@app.get("/api/dashboard")
def get_dashboard(user_id: str, account_id: str, year: int | None = None,
                  balance_type: BalanceType = BalanceType.REMAINING,
                  as_of: date | None = None):
    view = DashboardViewModel()
    controller = DashboardController(accounts, spending, view,
                                     today=(lambda: as_of) if as_of else date.today)
    try:
        controller.open_dashboard(user_id, account_id, year, balance_type)
    except (AccountNotFoundError, PlanYearNotFoundError) as error:
        raise HTTPException(status_code=404, detail=f"not found: {error}")
    except PermissionError as error:
        raise HTTPException(status_code=403, detail=str(error))
    account = accounts.find_account(account_id)
    return {"account": {"account_id": account.account_id,
                        "account_number": account.account_number},
            **view.to_dict()}

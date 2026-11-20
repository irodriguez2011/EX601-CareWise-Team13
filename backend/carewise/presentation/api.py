"""Composition root + HTTP API. The only place concrete classes are wired together.

CAREWISE_BACKEND=json      (default) read data/accounts.json and data/transactions.json
CAREWISE_BACKEND=postgres  read PostgreSQL; set CAREWISE_DATABASE_URL
CAREWISE_DATA_DIR          folder with the JSON cache (default: ./data)
CAREWISE_LOG_DIR           folder for api.log, the error log (default: ./logs, DASH-ADR-015)
"""
import logging
import os
from datetime import date
from decimal import Decimal
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, HTTPException, Request
from fastapi.exception_handlers import (
    http_exception_handler, request_validation_exception_handler,
)
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException as StarletteHTTPException

from carewise.budget.controller import BudgetController
from carewise.budget.repositories import InMemoryAlertRepository
from carewise.budget.services import BudgetService
from carewise.data.database import PsycopgConnection
from carewise.data.json_repositories import (
    JsonBudgetRepository, JsonFSARepository, JsonTransactionRepository,
)
from carewise.data.postgres_repositories import PostgresFSARepository, PostgresTransactionRepository
from carewise.domain.models import AccountNotFoundError, BalanceType, PlanYearNotFoundError
from carewise.domain.repositories import BudgetRepository, FSARepository, TransactionRepository
from carewise.domain.spending_service import SpendingService
from carewise.products.api import build_products_router

from .dashboard_controller import DashboardController
from .dashboard_view import DashboardViewModel

DEFAULT_DATA_DIR = Path(__file__).resolve().parents[3] / "data"
DEFAULT_LOG_DIR = Path(__file__).resolve().parents[3] / "logs"

logger = logging.getLogger("carewise.api")


def configure_logging(log_dir: str | Path | None = None) -> Path:
    """Error log (DASH-ADR-015): every 4xx/5xx reply goes to <log_dir>/api.log,
    rotated at 1 MB with 3 old copies kept. Returns the log file path."""
    folder = Path(log_dir or os.environ.get("CAREWISE_LOG_DIR", DEFAULT_LOG_DIR))
    folder.mkdir(parents=True, exist_ok=True)
    log_file = folder / "api.log"
    for old in list(logger.handlers):  # re-configuring (tests) replaces the file handler
        logger.removeHandler(old)
        old.close()
    handler = RotatingFileHandler(log_file, maxBytes=1_000_000, backupCount=3, encoding="utf-8")
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    logger.propagate = False
    return log_file


def _log_error_reply(request: Request, status: int, detail) -> None:
    target = request.url.path + (f"?{request.url.query}" if request.url.query else "")
    level = logging.ERROR if status >= 500 else logging.WARNING
    logger.log(level, "%s %s -> %s %s", request.method, target, status, detail)


def build_repositories() -> tuple[FSARepository, TransactionRepository]:
    if os.environ.get("CAREWISE_BACKEND", "json") == "postgres":
        connection = PsycopgConnection(os.environ["CAREWISE_DATABASE_URL"])
        return PostgresFSARepository(connection), PostgresTransactionRepository(connection)
    data_dir = Path(os.environ.get("CAREWISE_DATA_DIR", DEFAULT_DATA_DIR))
    return (JsonFSARepository(data_dir / "accounts.json"),
            JsonTransactionRepository(data_dir / "transactions.json"))


def build_budget_repository(accounts: FSARepository) -> BudgetRepository | None:
    """Budget setup writes. JSON mode saves into accounts.json; PostgreSQL writes are
    not built yet, so in that mode the write endpoints answer 501."""
    if isinstance(accounts, JsonFSARepository):
        data_dir = Path(os.environ.get("CAREWISE_DATA_DIR", DEFAULT_DATA_DIR))
        return JsonBudgetRepository(accounts, data_dir / "accounts.json")
    return None


accounts, transactions = build_repositories()
spending = SpendingService(transactions)
budgets = build_budget_repository(accounts)
# Stored alert history is not built yet (DASH-ADR-002 keeps the dashboard read-only):
# the page shows the threshold_reached / exceeded flags, and this in-memory store only
# lets update_budget resolve alerts as BudgetService expects.
alerts = InMemoryAlertRepository()

app = FastAPI(title="CareWise API")
app.add_middleware(  # lets a React dev server (Vite) call this API later
    CORSMiddleware, allow_origins=["http://localhost:5173"],
    allow_methods=["GET", "POST", "PUT", "DELETE"],          # POST/PUT/DELETE: budget setup
    allow_headers=["*"],
)
configure_logging()
app.include_router(build_products_router(accounts, spending))  # Products page (ADR-0003)


# --- error log (DASH-ADR-015): log, then reply exactly as FastAPI would --------

@app.exception_handler(StarletteHTTPException)
async def log_http_error(request: Request, exc: StarletteHTTPException):
    _log_error_reply(request, exc.status_code, exc.detail)  # 403, 404 (ours or unknown route)
    return await http_exception_handler(request, exc)


@app.exception_handler(RequestValidationError)
async def log_validation_error(request: Request, exc: RequestValidationError):
    _log_error_reply(request, 422, exc.errors())  # e.g. year=abc
    return await request_validation_exception_handler(request, exc)


@app.exception_handler(Exception)
async def log_unexpected_error(request: Request, exc: Exception):
    target = request.url.path + (f"?{request.url.query}" if request.url.query else "")
    logger.error("%s %s -> 500 %s", request.method, target, exc, exc_info=exc)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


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
    user = accounts.find_user(user_id)       # the owner: open_dashboard checked it (I3)
    return {"account": {"account_id": account.account_id,
                        "account_number": account.account_number},
            "user": {"user_id": user.user_id, "name": user.name} if user else None,
            **view.to_dict()}


# --- Budget setup page (budget slice) --------------------------------------

Money = Annotated[Decimal, Field(max_digits=12, decimal_places=2, allow_inf_nan=False)]
Percent = Annotated[Decimal, Field(max_digits=5, decimal_places=2, allow_inf_nan=False)]


class NewBudget(BaseModel):
    user_id: str
    account_id: str
    year: int | None = None
    category_id: str
    budget_amount: Money
    alert_threshold: Percent                  # whole percent: 75 means 75%
    start_date: date | None = None            # default: the plan year's dates
    end_date: date | None = None


class BudgetChange(BaseModel):
    user_id: str
    budget_amount: Money
    alert_threshold: Percent


def _budget_controller(as_of: date | None = None) -> BudgetController:
    service = BudgetService(accounts, budgets, alerts,
                            today=(lambda: as_of) if as_of else date.today)
    return BudgetController(accounts, service, spending,
                            today=(lambda: as_of) if as_of else date.today)


def _run_budget_call(call):
    """Budget rules -> HTTP: 422 rule broken, 403 not your account, 404 not found."""
    try:
        return call()
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error))
    except PermissionError as error:
        raise HTTPException(status_code=403, detail=str(error))
    except LookupError as error:
        raise HTTPException(status_code=404, detail=f"not found: {error}")


def _require_budget_writes() -> None:
    if budgets is None:
        raise HTTPException(status_code=501,
                            detail="saving budgets is only available with CAREWISE_BACKEND=json")


@app.get("/api/budget-setup")
def get_budget_setup(user_id: str, account_id: str, year: int | None = None,
                     as_of: date | None = None):
    """Opens the Budget setup page from the dashboard link (FR-06, FR-08)."""
    return _run_budget_call(
        lambda: _budget_controller(as_of).show_setup_options(user_id, account_id, year))


@app.post("/api/budgets", status_code=201)
def create_budget(body: NewBudget, as_of: date | None = None):
    """FR-06: create a category budget in the selected plan year."""
    _require_budget_writes()
    return _run_budget_call(lambda: _budget_controller(as_of).create_budget(
        body.user_id, body.account_id, body.year, body.category_id,
        body.budget_amount, body.alert_threshold, body.start_date, body.end_date))


@app.put("/api/budgets/{budget_id}")
def update_budget(budget_id: str, body: BudgetChange, as_of: date | None = None):
    """FR-07: change a budget's amount and alert threshold (not in a history year)."""
    _require_budget_writes()
    return _run_budget_call(lambda: _budget_controller(as_of).update_budget(
        body.user_id, budget_id, body.budget_amount, body.alert_threshold))


@app.delete("/api/budgets/{budget_id}")
def delete_budget(budget_id: str, user_id: str, as_of: date | None = None):
    """Remove a category budget the user no longer wants (not in a history year)."""
    _require_budget_writes()
    return _run_budget_call(lambda: _budget_controller(as_of).delete_budget(user_id, budget_id))

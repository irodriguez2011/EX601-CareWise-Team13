"""Composition root + HTTP API. The only place concrete classes are wired together.

CAREWISE_BACKEND=json      (default) read data/accounts.json and data/transactions.json
CAREWISE_BACKEND=postgres  read PostgreSQL; set CAREWISE_DATABASE_URL
CAREWISE_DATA_DIR          folder with the JSON cache (default: ./data)
CAREWISE_LOG_DIR           folder for api.log, the error log (default: ./logs, DASH-ADR-015)
"""
import logging
import os
from datetime import date
from logging.handlers import RotatingFileHandler
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.exception_handlers import (
    http_exception_handler, request_validation_exception_handler,
)
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from carewise.data.database import PsycopgConnection
from carewise.data.json_repositories import JsonFSARepository, JsonTransactionRepository
from carewise.data.postgres_repositories import PostgresFSARepository, PostgresTransactionRepository
from carewise.domain.models import AccountNotFoundError, BalanceType, PlanYearNotFoundError
from carewise.domain.repositories import FSARepository, TransactionRepository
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


accounts, transactions = build_repositories()
spending = SpendingService(transactions)

app = FastAPI(title="CareWise API")
app.add_middleware(  # lets a React dev server (Vite) call this API later
    CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["GET", "POST"],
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
    return {"account": {"account_id": account.account_id,
                        "account_number": account.account_number},
            **view.to_dict()}

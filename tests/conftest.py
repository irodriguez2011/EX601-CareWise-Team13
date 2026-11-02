"""Fixtures for the dashboard tests.

Default run (no server needed): the committed JSON cache in data/ -> repositories
-> SpendingService -> DashboardController.

With CAREWISE_TEST_DSN set (a PostgreSQL server you can create schemas in), every
controller test also runs against PostgreSQL, and the Postgres-only tests run
(tests/test_schema.py and the sync/parity tests). Each of those tests gets its
own throwaway schema loaded from sql/schema.sql + sql/account.sql, so the
database named in the DSN is never changed.
"""
import os
import uuid
from pathlib import Path

import pytest

from carewise.data.database import PsycopgConnection, opened
from carewise.data.json_repositories import JsonFSARepository, JsonTransactionRepository
from carewise.data.postgres_repositories import (
    PostgresFSARepository, PostgresTransactionRepository,
)
from carewise.domain.spending_service import SpendingService
from carewise.presentation.dashboard_controller import DashboardController

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
SQL_DIR = ROOT / "sql"
TEST_DSN = os.environ.get("CAREWISE_TEST_DSN")

BACKENDS = ["json_cache"] + (["postgres"] if TEST_DSN else [])

needs_postgres = pytest.mark.skipif(
    not TEST_DSN, reason="set CAREWISE_TEST_DSN to run the PostgreSQL tests")


class RecordingDashboard:
    """Spy view: records every show_* call in order (display only, Section 6.1)."""

    def __init__(self):
        self.calls = []

    def show_notification(self, notice):
        self.calls.append(("show_notification", notice))

    def show_balance(self, plan_year, amount_spent, balance_type):
        self.calls.append(("show_balance", plan_year, amount_spent, balance_type))

    def show_budgets(self, budgets, amounts_spent):
        self.calls.append(("show_budgets", budgets, amounts_spent))

    def show_history(self, plan_years, amounts_spent):
        self.calls.append(("show_history", plan_years, amounts_spent))

    def names(self):
        return [c[0] for c in self.calls]

    def call(self, name):
        found = [c for c in self.calls if c[0] == name]
        assert len(found) <= 1, f"{name} called {len(found)} times"
        return found[0] if found else None


class SchemaConnection(PsycopgConnection):
    """PsycopgConnection pinned to one throwaway schema (tests only)."""

    def __init__(self, dsn: str, schema: str):
        super().__init__(dsn)
        self.schema = schema
        self.connects = 0
        self.closes = 0

    def connect(self) -> "SchemaConnection":
        super().connect()
        self.connects += 1
        self._conn.execute(f'SET search_path TO "{self.schema}"')
        self._conn.commit()
        return self

    def close(self) -> None:
        self.closes += 1
        super().close()

    def execute(self, sql: str, params: tuple = ()) -> None:
        """Change the dummy data (tests only). A failed statement is rolled back."""
        with opened(self) as db:
            db._conn.execute(sql, params or None)
            db._conn.commit()


@pytest.fixture
def database():
    """A PostgreSQL schema holding sql/schema.sql + sql/account.sql (needs the DSN)."""
    if not TEST_DSN:
        pytest.skip("set CAREWISE_TEST_DSN to run the PostgreSQL tests")
    import psycopg
    schema = f"carewise_test_{uuid.uuid4().hex[:12]}"
    with psycopg.connect(TEST_DSN, autocommit=True) as admin:
        admin.execute(f'CREATE SCHEMA "{schema}"')
        try:
            connection = SchemaConnection(TEST_DSN, schema)
            for name in ("schema.sql", "account.sql"):
                connection.execute((SQL_DIR / name).read_text())
            connection.connects = connection.closes = 0
            yield connection
        finally:
            admin.execute(f'DROP SCHEMA "{schema}" CASCADE')


@pytest.fixture
def json_cache():
    """The committed cache files (accounts.json, transactions.json)."""
    return DATA_DIR / "accounts.json", DATA_DIR / "transactions.json"


@pytest.fixture(params=BACKENDS)
def backend(request):
    """(FSARepository, TransactionRepository) from each source."""
    if request.param == "json_cache":
        return (JsonFSARepository(DATA_DIR / "accounts.json"),
                JsonTransactionRepository(DATA_DIR / "transactions.json"))
    database = request.getfixturevalue("database")
    return PostgresFSARepository(database), PostgresTransactionRepository(database)


@pytest.fixture
def view():
    return RecordingDashboard()


@pytest.fixture
def make_controller(backend, view):
    """Build a controller whose clock is fixed to the given date."""
    fsa_repo, tx_repo = backend

    def build(as_of):
        return DashboardController(fsa_repo, SpendingService(tx_repo), view,
                                   today=lambda: as_of)
    return build

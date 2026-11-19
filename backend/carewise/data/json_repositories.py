"""Cached-JSON implementations. The file is read once and kept in memory
(Section 11, Performance); re-run the sync script to refresh it.

The files use the FDX layout described in mapping.py (DASH-ADR-013).
"""
import json
import threading
from datetime import date
from pathlib import Path

from carewise.domain.models import CategoryBudget, FSAAccount, Transaction, User
from carewise.domain.repositories import BudgetRepository, FSARepository, TransactionRepository

from .json_export import write_json_atomically
from .mapping import (
    account_from_fdx, account_to_fdx, accounts_from_documents, as_date, as_money,
    transaction_from_fdx, transactions_from_documents, user_from_document,
    user_from_fdx_extension,
)


class _JsonFile:
    def __init__(self, file_path: str | Path):
        self._file_path = Path(file_path)
        self._data: dict | None = None

    @property
    def data(self) -> dict:
        if self._data is None:
            self._data = json.loads(self._file_path.read_text(encoding="utf-8"))
        return self._data


class JsonFSARepository(FSARepository):
    def __init__(self, file_path: str | Path):
        self._file = _JsonFile(file_path)
        self._documents: list[dict] | None = None

    @property
    def _accounts(self) -> list[dict]:
        if self._documents is None:
            self._documents = [account_from_fdx(a) for a in self._file.data["accounts"]]
        return self._documents

    def find_account(self, account_id: str) -> FSAAccount | None:
        docs = [a for a in self._accounts if a["account_id"] == account_id]
        return accounts_from_documents(docs)[0] if docs else None

    def find_accounts_for_user(self, user_id: str) -> list[FSAAccount]:
        return accounts_from_documents(
            [a for a in self._accounts if a["user_id"] == user_id])

    def find_user(self, user_id: str) -> User | None:
        users = self._file.data.get("carewise", {}).get("users", [])
        docs = [user_from_fdx_extension(u) for u in users if u["userId"] == user_id]
        return user_from_document(docs[0], self.find_accounts_for_user(user_id)) if docs else None


class JsonTransactionRepository(TransactionRepository):
    def __init__(self, file_path: str | Path):
        self._file = _JsonFile(file_path)
        self._documents: list[dict] | None = None

    @property
    def _transactions(self) -> list[dict]:
        if self._documents is None:
            self._documents = [transaction_from_fdx(t) for t in self._file.data["transactions"]]
        return self._documents

    def find_for_period(self, account_id: str, start_date: date, end_date: date,
                        category_id: str | None = None) -> list[Transaction]:
        return transactions_from_documents([
            t for t in self._transactions
            if t["account_id"] == account_id
            and start_date <= as_date(t["transaction_date"]) <= end_date
            and (category_id is None or t["category_id"] == category_id)
        ])


class JsonBudgetRepository(BudgetRepository):
    """Budget setup writes (budget slice). Budgets live inside their plan year in
    accounts.json, so this edits the same in-memory documents JsonFSARepository
    reads: a budget saved here shows on the dashboard without a restart.

    A new budget goes into the account's plan year that contains its whole period
    (BUDGET-ADR-001). Each save rewrites the file atomically (temp file + rename),
    so a crash keeps the previous file.
    """

    def __init__(self, accounts: JsonFSARepository, file_path: str | Path):
        self._accounts = accounts
        self._file_path = Path(file_path)
        self._lock = threading.Lock()

    def find_by_id(self, budget_id: str) -> CategoryBudget | None:
        for account in accounts_from_documents(self._accounts._accounts):
            for plan_year in account.plan_years:
                for budget in plan_year.budgets:
                    if budget.budget_id == budget_id:
                        return budget
        return None

    def save(self, budget: CategoryBudget) -> CategoryBudget:
        with self._lock:
            account = next((a for a in self._accounts._accounts
                            if a["account_id"] == budget.account_id), None)
            if account is None:
                raise LookupError(f"account {budget.account_id} not found")
            row = _budget_row(budget)
            for plan_year in account["plan_years"]:
                rows = plan_year.setdefault("budgets", [])
                for i, existing in enumerate(rows):
                    if existing["budget_id"] == budget.budget_id:
                        rows[i] = row
                        self._write()
                        return budget
            plan_year = next((p for p in account["plan_years"]
                              if as_date(p["start_date"]) <= budget.start_date
                              and budget.end_date <= as_date(p["end_date"])), None)
            if plan_year is None:
                raise ValueError("budget period must lie inside one plan year")
            plan_year.setdefault("budgets", []).append(row)
            self._write()
            return budget

    def delete(self, budget_id: str) -> bool:
        with self._lock:
            for account in self._accounts._accounts:
                for plan_year in account["plan_years"]:
                    rows = plan_year.get("budgets", [])
                    for i, existing in enumerate(rows):
                        if existing["budget_id"] == budget_id:
                            del rows[i]
                            self._write()
                            return True
            return False

    def _write(self) -> None:
        write_json_atomically(self._file_path, {
            "accounts": [account_to_fdx(a) for a in self._accounts._accounts],
            "carewise": self._accounts._file.data.get("carewise", {}),
        })


def _budget_row(budget: CategoryBudget) -> dict:
    """Same keys and text money format as the rows the sync script writes."""
    return {
        "budget_id": budget.budget_id,
        "category_id": budget.category.category_id,
        "category_name": budget.category.category_name,
        "budget_amount": str(as_money(budget.budget_amount)),
        "alert_threshold": str(as_money(budget.alert_threshold)),
        "start_date": budget.start_date.isoformat(),
        "end_date": budget.end_date.isoformat(),
    }

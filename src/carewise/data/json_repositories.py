"""Cached-JSON implementations. The file is read once and kept in memory
(Section 11, Performance); re-run the sync script to refresh it.

The files use the FDX layout described in mapping.py (DASH-ADR-013).
"""
import json
from datetime import date
from pathlib import Path

from carewise.domain.models import FSAAccount, Transaction, User
from carewise.domain.repositories import FSARepository, TransactionRepository

from .mapping import (
    account_from_fdx, accounts_from_documents, as_date, transaction_from_fdx,
    transactions_from_documents, user_from_document, user_from_fdx_extension,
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

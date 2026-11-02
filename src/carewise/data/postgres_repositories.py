"""PostgreSQL implementations. SQL lives only in this file (Dependency Inversion)."""
from datetime import date

from carewise.domain.models import FSAAccount, Transaction, User
from carewise.domain.repositories import FSARepository, TransactionRepository

from .database import DatabaseConnection, opened
from .mapping import (
    accounts_from_documents, as_date, as_money, transactions_from_documents, user_from_document,
)


def fetch_account_documents(connection: DatabaseConnection, where: str = "",
                            params: tuple = ()) -> list[dict]:
    """Accounts with their plan years, grace periods and budgets, as nested dicts.

    `where` is a fixed clause on fsa_accounts (never user input); values go in `params`.
    """
    accounts_of = f"SELECT account_id FROM fsa_accounts {where}"
    years_of = f"SELECT plan_year_id FROM plan_years WHERE account_id IN ({accounts_of})"
    with opened(connection) as db:
        accounts = db.fetch_all(
            f"SELECT account_id, account_number, user_id, account_status "
            f"FROM fsa_accounts {where} ORDER BY account_id", params)
        years = db.fetch_all(
            f"SELECT plan_year_id, account_id, year_number, total_amount, start_date, end_date "
            f"FROM plan_years WHERE account_id IN ({accounts_of}) "
            f"ORDER BY account_id, year_number", params)
        graces = db.fetch_all(
            f"SELECT plan_year_id, start_date, end_date FROM grace_periods "
            f"WHERE plan_year_id IN ({years_of})", params)
        budgets = db.fetch_all(
            f"SELECT b.budget_id, b.plan_year_id, b.category_id, c.category_name, "
            f"b.budget_amount, b.alert_threshold, b.start_date, b.end_date "
            f"FROM category_budgets b JOIN spending_categories c ON c.category_id = b.category_id "
            f"WHERE b.plan_year_id IN ({years_of}) ORDER BY b.budget_id", params)

    grace_by_year = {g["plan_year_id"]: g for g in graces}
    documents = []
    for acc in accounts:
        plan_years = []
        for py in (y for y in years if y["account_id"] == acc["account_id"]):
            g = grace_by_year.get(py["plan_year_id"])
            plan_years.append({
                "plan_year_id": py["plan_year_id"],
                "year": py["year_number"],
                "total_amount": as_money(py["total_amount"]),
                "start_date": as_date(py["start_date"]),
                "end_date": as_date(py["end_date"]),
                "grace_period": {"start_date": as_date(g["start_date"]),
                                 "end_date": as_date(g["end_date"])} if g else None,
                "budgets": [
                    {"budget_id": b["budget_id"], "category_id": b["category_id"],
                     "category_name": b["category_name"],
                     "budget_amount": as_money(b["budget_amount"]),
                     "alert_threshold": as_money(b["alert_threshold"]),
                     "start_date": as_date(b["start_date"]), "end_date": as_date(b["end_date"])}
                    for b in budgets if b["plan_year_id"] == py["plan_year_id"]
                ],
            })
        documents.append({**acc, "plan_years": plan_years})
    return documents


def fetch_user_documents(connection: DatabaseConnection, where: str = "",
                         params: tuple = ()) -> list[dict]:
    with opened(connection) as db:
        return db.fetch_all(
            f"SELECT user_id, name, username, email FROM users {where} ORDER BY user_id",
            params)


def fetch_transaction_documents(connection: DatabaseConnection, where: str = "",
                                params: tuple = ()) -> list[dict]:
    with opened(connection) as db:
        rows = db.fetch_all(
            "SELECT transaction_id, account_id, category_id, amount, transaction_date, "
            f"description FROM transactions {where} ORDER BY transaction_date, transaction_id",
            params)
    return [{**r, "amount": as_money(r["amount"]),
             "transaction_date": as_date(r["transaction_date"])} for r in rows]


class PostgresFSARepository(FSARepository):
    def __init__(self, connection: DatabaseConnection):
        self._connection = connection

    def find_account(self, account_id: str) -> FSAAccount | None:
        found = accounts_from_documents(
            fetch_account_documents(self._connection, "WHERE account_id = %s", (account_id,)))
        return found[0] if found else None

    def find_accounts_for_user(self, user_id: str) -> list[FSAAccount]:
        return accounts_from_documents(
            fetch_account_documents(self._connection, "WHERE user_id = %s", (user_id,)))

    def find_user(self, user_id: str) -> User | None:
        found = fetch_user_documents(self._connection, "WHERE user_id = %s", (user_id,))
        return user_from_document(found[0], self.find_accounts_for_user(user_id)) if found else None


class PostgresTransactionRepository(TransactionRepository):
    def __init__(self, connection: DatabaseConnection):
        self._connection = connection

    def find_for_period(self, account_id: str, start_date: date, end_date: date,
                        category_id: str | None = None) -> list[Transaction]:
        where = "WHERE account_id = %s AND transaction_date BETWEEN %s AND %s"
        params: tuple = (account_id, start_date, end_date)
        if category_id is not None:
            where += " AND category_id = %s"
            params += (category_id,)
        return transactions_from_documents(
            fetch_transaction_documents(self._connection, where, params))

"""Turns account/transaction documents (dicts) into domain objects, and converts
the cached JSON files to and from the FDX layout.

Both sources produce the same document shape, so PostgreSQL and the JSON cache
build identical objects (Liskov, ADR-002).

FDX (Financial Data Exchange) layout of the JSON cache, DASH-ADR-013:
  * each account is wrapped in its FDX account-type key (`depositAccount`),
    each transaction in `depositTransaction`; the field names inside are the
    common FDX names and are UNVERIFIED against the FDX specification;
  * everything FDX has no field for (user, plan years, grace period, budgets,
    spending category) sits in a `carewise` extension object, in camelCase;
  * balances are left out on purpose: spent and remaining are derived from
    transactions (ADR-003), so there is nothing to store twice.
No FDX endpoint is called: linking a real account is out of scope.
"""
import re
from datetime import date, datetime
from decimal import Decimal

from carewise.domain.models import (
    CategoryBudget, FSAAccount, GracePeriod, PlanYear, SpendingCategory, Transaction, User,
)

FDX_ACCOUNT_TYPE = "depositAccount"            # closest public FDX type for an FSA
FDX_TRANSACTION_TYPE = "depositTransaction"
_STATUS_TO_FDX = {"active": "OPEN", "closed": "CLOSED"}
_STATUS_FROM_FDX = {fdx: ours for ours, fdx in _STATUS_TO_FDX.items()}


def as_date(value) -> date:
    """A date, an ISO date ("2026-01-01") or an ISO timestamp ("2026-01-01T00:00:00Z")."""
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    text = str(value)
    return datetime.fromisoformat(text).date() if len(text) > 10 else date.fromisoformat(text)


def as_decimal(value) -> Decimal:
    return value if isinstance(value, Decimal) else Decimal(str(value))


def as_money(value) -> Decimal:
    """Two decimal places, like NUMERIC(12,2), whatever the database driver returned."""
    return as_decimal(value).quantize(Decimal("0.01"))


def accounts_from_documents(documents: list[dict]) -> list[FSAAccount]:
    return [_account(doc) for doc in documents]


def transactions_from_documents(documents: list[dict]) -> list[Transaction]:
    return [
        Transaction(
            d["transaction_id"], d["account_id"], d["category_id"],
            as_decimal(d["amount"]), as_date(d["transaction_date"]),
            d.get("description") or "",
        )
        for d in documents
    ]


def user_from_document(doc: dict, accounts: list[FSAAccount]) -> User:
    return User(doc["user_id"], doc["name"], doc["username"], doc["email"], list(accounts))


def _account(doc: dict) -> FSAAccount:
    return FSAAccount(
        doc["account_id"], doc["account_number"], doc["user_id"], doc["account_status"],
        [_plan_year(doc["account_id"], p) for p in doc["plan_years"]],
    )


def _plan_year(account_id: str, doc: dict) -> PlanYear:
    grace = doc.get("grace_period")
    return PlanYear(
        doc["plan_year_id"], int(doc["year"]), as_decimal(doc["total_amount"]),
        as_date(doc["start_date"]), as_date(doc["end_date"]),
        budgets=[_budget(account_id, b) for b in doc.get("budgets", [])],
        grace_period=GracePeriod(as_date(grace["start_date"]), as_date(grace["end_date"]))
        if grace else None,
    )


def _budget(account_id: str, doc: dict) -> CategoryBudget:
    return CategoryBudget(
        doc["budget_id"], account_id,
        SpendingCategory(doc["category_id"], doc["category_name"]),
        as_decimal(doc["budget_amount"]), as_decimal(doc["alert_threshold"]),
        as_date(doc["start_date"]), as_date(doc["end_date"]),
    )


# --- FDX layout of the JSON cache (DASH-ADR-013) ---------------------------

def _camel(key: str) -> str:
    head, *rest = key.split("_")
    return head + "".join(word.title() for word in rest)


def _snake(key: str) -> str:
    return re.sub(r"(?<!^)(?=[A-Z])", "_", key).lower()


def _convert_keys(value, convert):
    if isinstance(value, dict):
        return {convert(k): _convert_keys(v, convert) for k, v in value.items()}
    if isinstance(value, list):
        return [_convert_keys(v, convert) for v in value]
    return value


def account_to_fdx(doc: dict) -> dict:
    """Account document -> FDX account (the FDX names are unverified)."""
    return {FDX_ACCOUNT_TYPE: {
        "accountId": doc["account_id"],
        "accountNumberDisplay": doc["account_number"],
        "status": _STATUS_TO_FDX[doc["account_status"]],
        "currency": {"currencyCode": "USD"},
        "carewise": _convert_keys(
            {"user_id": doc["user_id"], "plan_years": doc["plan_years"]}, _camel),
    }}


def account_from_fdx(item: dict) -> dict:
    """FDX account -> account document. The account-type key is not checked, so a
    feed that files the FSA under another descriptor key is read the same way."""
    descriptor = next(iter(item.values()))
    extension = _convert_keys(descriptor["carewise"], _snake)
    try:
        status = _STATUS_FROM_FDX[descriptor["status"]]
    except KeyError:
        raise ValueError(f"unknown account status: {descriptor['status']!r}") from None
    return {
        "account_id": descriptor["accountId"],
        "account_number": descriptor["accountNumberDisplay"],
        "user_id": extension["user_id"],
        "account_status": status,
        "plan_years": extension.get("plan_years", []),
    }


def user_to_fdx_extension(doc: dict) -> dict:
    return _convert_keys(doc, _camel)


def user_from_fdx_extension(doc: dict) -> dict:
    return _convert_keys(doc, _snake)


def transaction_to_fdx(doc: dict) -> dict:
    """Transaction document -> FDX transaction. Amounts stay text, never floats."""
    return {FDX_TRANSACTION_TYPE: {
        "transactionId": doc["transaction_id"],
        "accountId": doc["account_id"],
        "postedTimestamp": f"{as_date(doc['transaction_date']).isoformat()}T00:00:00Z",
        "description": doc.get("description") or "",
        "amount": str(abs(as_decimal(doc["amount"]))),
        "debitCreditMemo": "CREDIT" if as_decimal(doc["amount"]) < 0 else "DEBIT",
        "carewise": {"categoryId": doc["category_id"]},
    }}


def transaction_from_fdx(item: dict) -> dict:
    descriptor = next(iter(item.values()))
    memo = descriptor.get("debitCreditMemo", "DEBIT")
    if memo not in ("DEBIT", "CREDIT"):
        raise ValueError("debitCreditMemo must be DEBIT or CREDIT")
    amount = abs(as_decimal(descriptor["amount"]))  # text or number: as_decimal reads both
    return {
        "transaction_id": descriptor["transactionId"],
        "account_id": descriptor["accountId"],
        "category_id": descriptor["carewise"]["categoryId"],
        # CREDIT = a refund: stored as a negative amount so it reduces spent (DASH-ADR-016)
        "amount": str(-amount if memo == "CREDIT" else amount),
        "transaction_date": descriptor["postedTimestamp"],
        "description": descriptor.get("description") or "",
    }

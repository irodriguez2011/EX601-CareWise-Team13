"""Domain layer for the Category budgets slice (Nathan Bui): budgets, spending and alerts.

Minimal core built from the Checkpoint 1 design (Section 6.3).
Money is Decimal; the alert threshold is a percent in (0, 100].
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from enum import Enum
from itertools import count

_ids = count(1)


def _next_id(prefix: str) -> str:
    return f"{prefix}-{next(_ids)}"


@dataclass(frozen=True)
class SpendingCategory:
    category_id: str
    category_name: str


@dataclass(frozen=True)
class Transaction:
    account_id: str
    category_id: str
    transaction_date: date
    transaction_amount: Decimal
    description: str = ""


class AlertType(Enum):
    THRESHOLD_REACHED = "threshold_reached"
    EXCEEDED = "exceeded"


@dataclass
class BudgetAlert:
    budget_id: str
    alert_type: AlertType
    alert_date: date
    amount_spent: Decimal
    alert_status: str = "active"
    alert_id: str = field(default_factory=lambda: _next_id("alert"))


class CategoryBudget:
    """A spending budget for one category, one account, one period."""

    def __init__(self, account_id: str, category: SpendingCategory,
                 amount: Decimal, alert_threshold: Decimal,
                 start_date: date, end_date: date,
                 budget_id: str | None = None) -> None:
        self._validate(amount, alert_threshold)
        if end_date < start_date:
            raise ValueError("end date must not be before start date")
        self.budget_id = budget_id or _next_id("budget")
        self.account_id = account_id
        self.category = category
        self.budget_amount = Decimal(amount)
        self.alert_threshold = Decimal(alert_threshold)
        self.start_date = start_date
        self.end_date = end_date

    # ---- Rules 1 and 2: amount > 0, threshold in (0, 100] ----
    @staticmethod
    def _validate(amount: Decimal, alert_threshold: Decimal) -> None:
        if amount <= 0:
            raise ValueError("budget amount must be greater than $0")
        if alert_threshold <= 0 or alert_threshold > 100:
            raise ValueError("alert threshold must be above 0% and at most 100%")

    def update_budget(self, amount: Decimal, alert_threshold: Decimal) -> None:
        self._validate(amount, alert_threshold)   # validate both before changing either
        self.budget_amount = Decimal(amount)
        self.alert_threshold = Decimal(alert_threshold)

    # ---- Rule 3: which transactions count ----
    def counts_toward(self, transaction: Transaction) -> bool:
        return (transaction.account_id == self.account_id
                and transaction.category_id == self.category.category_id
                and self.start_date <= transaction.transaction_date <= self.end_date)

    # ---- Rule 4: spent is derived, never stored ----
    def calculate_amount_spent(self, transactions: list[Transaction]) -> Decimal:
        return sum((t.transaction_amount for t in transactions if self.counts_toward(t)),
                   Decimal("0"))

    def calculate_remaining(self, amount_spent: Decimal) -> Decimal:
        return self.budget_amount - amount_spent

    def threshold_amount(self) -> Decimal:
        return self.budget_amount * self.alert_threshold / Decimal(100)

    def is_threshold_reached(self, amount_spent: Decimal) -> bool:
        return amount_spent >= self.threshold_amount()

    def is_exceeded(self, amount_spent: Decimal) -> bool:
        return amount_spent > self.budget_amount


class FSAAccount:
    def __init__(self, account_id: str, managed_by: set[str]) -> None:
        self.account_id = account_id
        self._managed_by = set(managed_by)

    def is_managed_by(self, user_id: str) -> bool:
        return user_id in self._managed_by

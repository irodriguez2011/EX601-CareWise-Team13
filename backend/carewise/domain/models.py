"""Domain entities for the dashboard slice (Checkpoint 1, Sections 5 and 6).

Each class owns the rules for the data it holds (GRASP: Information Expert).
No class here reads files, databases or HTTP: storage is behind the
repository interfaces. Spent and remaining amounts are never stored; they are
always calculated from transactions (ADR-003).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from enum import Enum
from typing import TYPE_CHECKING
from uuid import uuid4

if TYPE_CHECKING:  # products imports this module; import only for type hints
    from carewise.products.domain import EligibleProduct, PlannedPurchase

MAX_HISTORY_YEARS = 3          # FR-02
NOTIFICATION_WINDOW_DAYS = 90  # FR-03


def next_id(prefix: str) -> str:
    """Ids for budgets and alerts created in the app (budget-3f9c2a1b7e4d, ...).

    Random, not a counter: a counter starts again at 1 when the server restarts, and
    the next new budget would then overwrite the saved budget-1 in accounts.json.
    """
    return f"{prefix}-{uuid4().hex[:12]}"


class BalanceType(Enum):
    TOTAL = "total"
    SPENT = "spent"
    REMAINING = "remaining"


class AccountNotFoundError(LookupError):
    pass


class PlanYearNotFoundError(LookupError):
    pass


class PlanYearClosedError(ValueError):
    """A budget in a plan year that has already ended cannot be changed or removed."""


@dataclass(frozen=True)
class SpendingCategory:
    category_id: str
    category_name: str


@dataclass(frozen=True)
class Transaction:
    """A recorded fact (not a plan): money already spent."""

    transaction_id: str
    account_id: str
    category_id: str
    amount: Decimal
    transaction_date: date
    description: str = ""


@dataclass
class CategoryBudget:
    """One budget shared by all three slices: the dashboard shows it, budget setup
    creates and updates it, and products plan purchases in it (Checkpoint 1, ADR-003)."""

    budget_id: str | None     # None: a new id is given once the budget is valid
    account_id: str
    category: SpendingCategory
    budget_amount: Decimal
    alert_threshold: Decimal  # percent: > 0 and <= 100 (Rule 2)
    start_date: date
    end_date: date
    _planned_purchases: list[PlannedPurchase] = field(
        default_factory=list, init=False, repr=False)

    def __post_init__(self) -> None:
        self._validate(self.budget_amount, self.alert_threshold)
        if self.end_date < self.start_date:
            raise ValueError("budget must not end before it starts")
        self.budget_amount = Decimal(self.budget_amount)
        self.alert_threshold = Decimal(self.alert_threshold)
        if self.budget_id is None:
            self.budget_id = next_id("budget")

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

    def counts_toward(self, tx: Transaction) -> bool:
        """Rule 3: same account, same category, inside the budget period."""
        return (
            tx.account_id == self.account_id
            and tx.category_id == self.category.category_id
            and self.start_date <= tx.transaction_date <= self.end_date
        )

    def calculate_amount_spent(self, transactions: list[Transaction]) -> Decimal:
        """Net spent: purchases minus refunds (negative amounts), never below 0 (DASH-ADR-016)."""
        net = sum((t.amount for t in transactions if self.counts_toward(t)), Decimal("0"))
        return max(net, Decimal("0"))

    def calculate_remaining(self, amount_spent: Decimal) -> Decimal:
        """Never below zero: an exceeded budget shows $0 left, like the plan-year balance
        (DASH-ADR-016). is_exceeded() still tells that it went over."""
        return max(self.budget_amount - amount_spent, Decimal("0"))

    def threshold_amount(self) -> Decimal:
        return self.budget_amount * self.alert_threshold / Decimal("100")

    def is_threshold_reached(self, amount_spent: Decimal) -> bool:
        return amount_spent >= self.threshold_amount()

    def is_exceeded(self, amount_spent: Decimal) -> bool:
        return amount_spent > self.budget_amount

    def over_budget_amount(self, amount_spent: Decimal) -> Decimal:
        """How far spending went past the budget; $0 when it did not. Remaining stays at
        $0 for an exceeded budget (DASH-ADR-016), so the page shows this amount instead."""
        return max(amount_spent - self.budget_amount, Decimal("0"))

    # ---- planned purchases (products slice) ----
    @property
    def planned_purchases(self) -> tuple[PlannedPurchase, ...]:
        return tuple(self._planned_purchases)

    def add_planned_purchase(self, product: EligibleProduct, quantity: int) -> PlannedPurchase:
        from carewise.products.domain import PlannedPurchase  # products imports this module

        if not product.is_fsa_eligible():
            raise ValueError("Only FSA-eligible products can be added.")
        # A2 D1: checked here too, so the merge path cannot add 0 or a negative amount.
        if quantity < 1:
            raise ValueError("Quantity must be at least 1.")
        for purchase in self._planned_purchases:
            # A2 D2: compare ids, since each catalog load builds new product objects.
            if purchase.product.id == product.id:
                purchase.update_quantity(purchase.quantity + quantity)
                return purchase
        new_purchase = PlannedPurchase(product, quantity)
        self._planned_purchases.append(new_purchase)
        return new_purchase

    def find_planned_purchase(self, purchase_id: str) -> PlannedPurchase | None:
        for purchase in self._planned_purchases:
            if purchase.id == purchase_id:
                return purchase
        return None

    def remove_planned_purchase(self, purchase_id: str) -> None:
        self._planned_purchases = [p for p in self._planned_purchases if p.id != purchase_id]

    def calculate_total_planned(self) -> Decimal:
        return sum((p.calculate_estimated_cost() for p in self._planned_purchases), Decimal("0"))


@dataclass(frozen=True)
class GracePeriod:
    start_date: date
    end_date: date

    def __post_init__(self) -> None:
        if self.end_date < self.start_date:
            raise ValueError("grace period must not end before it starts")

    def length_days(self) -> int:
        """Inclusive: 2027-01-01 .. 2027-03-31 is the approved 90 days."""
        return (self.end_date - self.start_date).days + 1

    def is_active(self, as_of: date | None = None) -> bool:
        as_of = as_of or date.today()
        return self.start_date <= as_of <= self.end_date


@dataclass
class PlanYear:
    plan_year_id: str
    year: int
    total_amount: Decimal
    start_date: date
    end_date: date
    budgets: list[CategoryBudget] = field(default_factory=list)
    grace_period: GracePeriod | None = None

    def __post_init__(self) -> None:
        if self.total_amount < 0:
            raise ValueError("total amount must not be negative")
        if self.end_date < self.start_date:
            raise ValueError("plan year must not end before it starts")

    def contains(self, as_of: date) -> bool:
        return self.start_date <= as_of <= self.end_date

    def has_ended(self, as_of: date) -> bool:
        """A past (history) plan year: its budgets are read-only from then on."""
        return self.end_date < as_of

    def calculate_spent(self, transactions: list[Transaction]) -> Decimal:
        """Spent is always derived from transactions (never stored). Refunds are negative
        amounts and reduce it; net spent is never below 0 (DASH-ADR-016, gap G2)."""
        net = sum(
            (t.amount for t in transactions if self.contains(t.transaction_date)),
            Decimal("0"),
        )
        return max(net, Decimal("0"))

    def calculate_remaining(self, amount_spent: Decimal) -> Decimal:
        """Never below zero: an overspent year shows $0 remaining."""
        if amount_spent < 0:
            raise ValueError("amount spent must not be negative")
        return max(self.total_amount - amount_spent, Decimal("0"))

    def over_limit_amount(self, amount_spent: Decimal) -> Decimal:
        """How far spending went above the plan-year total; 0 when it did not (gap G1)."""
        return max(amount_spent - self.total_amount, Decimal("0"))


@dataclass
class FSAAccount:
    account_id: str
    account_number: str
    user_id: str
    account_status: str
    plan_years: list[PlanYear] = field(default_factory=list)

    def is_managed_by(self, user_id: str) -> bool:
        return bool(user_id) and self.user_id == user_id

    def find_plan_year(self, plan_year_id: str) -> PlanYear | None:
        return next((p for p in self.plan_years if p.plan_year_id == plan_year_id), None)

    def get_current_plan_year(self, as_of: date | None = None) -> PlanYear | None:
        """The year containing `as_of`; otherwise the year whose grace period is active."""
        as_of = as_of or date.today()
        containing = [p for p in self.plan_years if p.contains(as_of)]
        if containing:
            return max(containing, key=lambda p: p.start_date)
        in_grace = [p for p in self.plan_years
                    if p.grace_period is not None and p.grace_period.is_active(as_of)]
        return max(in_grace, key=lambda p: p.start_date) if in_grace else None

    def get_grace_plan_year(self, as_of: date | None = None) -> PlanYear | None:
        """An ended year whose approved grace period is still running while a newer
        year is current (G3/G4). It stays on the dashboard, not in history."""
        as_of = as_of or date.today()
        current = self.get_current_plan_year(as_of)
        in_grace = [p for p in self.plan_years
                    if p is not current and as_of > p.end_date
                    and p.grace_period is not None and p.grace_period.is_active(as_of)]
        return max(in_grace, key=lambda p: p.start_date) if in_grace else None

    def get_history(self, limit: int = MAX_HISTORY_YEARS,
                    as_of: date | None = None) -> list[PlanYear]:
        """Earlier plan years (not the current one, not one still in its grace period),
        newest first, never more than 3."""
        if limit < 0:
            raise ValueError("limit must not be negative")
        as_of = as_of or date.today()
        current = self.get_current_plan_year(as_of)
        grace_year = self.get_grace_plan_year(as_of)
        earlier = [p for p in self.plan_years
                   if p.start_date <= as_of and p is not current and p is not grace_year]
        earlier.sort(key=lambda p: p.start_date, reverse=True)
        return earlier[:min(limit, MAX_HISTORY_YEARS)]


@dataclass
class User:
    """The person who owns FSA accounts (Checkpoint 1, Section 5).

    `user_id` is an opaque id such as "u00122344": never built from the name.
    The repository fills `accounts`; the entity never loads anything itself.
    """
    user_id: str
    name: str
    username: str
    email: str
    accounts: list[FSAAccount] = field(default_factory=list)

    def get_accounts(self) -> list[FSAAccount]:
        return list(self.accounts)


def money_text(amount: Decimal) -> str:
    """$1,171 for whole dollars, $0.01 otherwise (the notices' money format)."""
    return f"${amount:,.0f}" if amount == amount.to_integral_value() else f"${amount:,.2f}"


def over_limit_message(plan_year: PlanYear, amount_spent: Decimal) -> str | None:
    """Gap G1 (DASH-ADR-016): shown below the deadline notice when spending is above the
    plan-year total. None when it is not."""
    over = plan_year.over_limit_amount(amount_spent)
    if over <= 0:
        return None
    return (f"You have spent over {money_text(over)} of the {plan_year.year} allowable FSA "
            "total. Please check your account.")


class DeadlineNotification:
    """Derived, never stored: expiry warning shown above the dashboard (FR-03, FR-04)."""

    def __init__(self) -> None:
        self.deadline: date | None = None
        self.amount_remaining: Decimal | None = None
        self.days_left: int | None = None
        self.in_grace_period = False
        self._applies = False

    def evaluate(self, plan_year: PlanYear, amount_remaining: Decimal,
                 as_of: date | None = None) -> bool:
        if not isinstance(amount_remaining, Decimal):
            raise TypeError("amount_remaining must be a Decimal")
        as_of = as_of or date.today()
        deadline = plan_year.end_date
        grace = plan_year.grace_period
        self.in_grace_period = (
            grace is not None and as_of > plan_year.end_date and grace.is_active(as_of))
        if self.in_grace_period:
            deadline = grace.end_date  # approved grace period: its end is the deadline
        self.deadline = deadline
        self.amount_remaining = amount_remaining
        self.days_left = (deadline - as_of).days
        self._applies = (
            amount_remaining > 0 and 0 <= self.days_left <= NOTIFICATION_WINDOW_DAYS
        )
        return self._applies

    def build_message(self) -> str:
        if not self._applies:
            raise ValueError("no deadline notification applies")
        money = money_text(self.amount_remaining)
        if self.days_left == 0:
            when = "today"
        elif self.days_left == 1:
            when = "in 1 day"
        else:
            when = f"in {self.days_left} days"
        d = self.deadline
        on = f"{d:%b} {d.day}, {d.year}"
        # DASH-ADR-017: one sentence, e.g. "$1,171 will expire in 76 days on Dec 31, 2026."
        # Money left from a plan year in its grace period:
        # "$600 will expire on Mar 31, 2027 after 80 days grace period ends."
        if self.in_grace_period:
            if self.days_left == 0:
                return f"{money} will expire today on {on} when the grace period ends."
            days = "1 day" if self.days_left == 1 else f"{self.days_left} days"
            return f"{money} will expire on {on} after {days} grace period ends."
        return f"{money} will expire {when} on {on}."

"""Repository interfaces (SOLID: Dependency Inversion, Interface Segregation).

Domain and presentation code depend on these, never on Json*/Postgres* classes.
Every implementation keeps the same contract (Liskov): a missing account is
None, an unknown user is None, a user without accounts is an empty list.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import date
from typing import TYPE_CHECKING

from .models import CategoryBudget, FSAAccount, Transaction, User

if TYPE_CHECKING:
    from carewise.budget.domain import BudgetAlert


class FSARepository(ABC):
    @abstractmethod
    def find_account(self, account_id: str) -> FSAAccount | None: ...

    @abstractmethod
    def find_accounts_for_user(self, user_id: str) -> list[FSAAccount]: ...

    @abstractmethod
    def find_user(self, user_id: str) -> User | None:
        """The user with their accounts loaded, or None."""


class TransactionRepository(ABC):
    """Read-only on purpose: the dashboard never writes transactions."""

    @abstractmethod
    def find_for_period(self, account_id: str, start_date: date, end_date: date,
                        category_id: str | None = None) -> list[Transaction]: ...


class BudgetRepository(ABC):
    """Shared by budget setup and products: a missing budget is None; save returns it."""

    @abstractmethod
    def find_by_id(self, budget_id: str) -> CategoryBudget | None: ...

    @abstractmethod
    def save(self, budget: CategoryBudget) -> CategoryBudget: ...

    def delete(self, budget_id: str) -> bool:
        """Removes the budget; False when there was none. Only the stores that budget
        setup writes to need it, so it is not abstract (Interface Segregation)."""
        raise NotImplementedError(f"{type(self).__name__} cannot delete budgets")


class AlertRepository(ABC):
    @abstractmethod
    def save(self, alert: BudgetAlert) -> BudgetAlert: ...

    @abstractmethod
    def find_for_budget(self, budget_id: str) -> list[BudgetAlert]: ...

    @abstractmethod
    def resolve_active(self, budget_id: str) -> int: ...

"""Repository interfaces (SOLID: Dependency Inversion, Interface Segregation).

Domain and presentation code depend on these, never on Json*/Postgres* classes.
Every implementation keeps the same contract (Liskov): a missing account is
None, an unknown user is None, a user without accounts is an empty list.
"""
from abc import ABC, abstractmethod
from datetime import date

from .models import FSAAccount, Transaction, User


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

"""Repository abstractions (ADR-002) and in-memory implementations for tests."""
from __future__ import annotations

import copy
from abc import ABC, abstractmethod

from .domain import BudgetAlert, CategoryBudget, FSAAccount


# ---- repository interfaces (ADR-002) ----
class FSARepository(ABC):
    @abstractmethod
    def find_account(self, account_id: str) -> FSAAccount | None: ...


class BudgetRepository(ABC):
    @abstractmethod
    def find_by_id(self, budget_id: str) -> CategoryBudget | None: ...

    @abstractmethod
    def save(self, budget: CategoryBudget) -> CategoryBudget: ...


class AlertRepository(ABC):
    @abstractmethod
    def save(self, alert: BudgetAlert) -> BudgetAlert: ...

    @abstractmethod
    def find_for_budget(self, budget_id: str) -> list[BudgetAlert]: ...

    @abstractmethod
    def resolve_active(self, budget_id: str) -> int: ...


class InMemoryFSARepository(FSARepository):
    def __init__(self, accounts: list[FSAAccount] | None = None) -> None:
        self._accounts = {a.account_id: a for a in (accounts or [])}

    def find_account(self, account_id):
        return self._accounts.get(account_id)


class InMemoryBudgetRepository(BudgetRepository):
    """Stores copies so a test can tell a saved budget from a mutated object."""

    def __init__(self) -> None:
        self._rows: dict[str, CategoryBudget] = {}
        self.save_calls = 0

    def find_by_id(self, budget_id):
        row = self._rows.get(budget_id)
        return copy.deepcopy(row) if row else None

    def save(self, budget):
        self.save_calls += 1
        self._rows[budget.budget_id] = copy.deepcopy(budget)
        return budget

    def all(self) -> list[CategoryBudget]:
        return list(self._rows.values())


class InMemoryAlertRepository(AlertRepository):
    def __init__(self) -> None:
        self._rows: list[BudgetAlert] = []

    def save(self, alert):
        self._rows.append(alert)
        return alert

    def find_for_budget(self, budget_id):
        return [a for a in self._rows if a.budget_id == budget_id]

    def resolve_active(self, budget_id):
        active = [a for a in self._rows
                  if a.budget_id == budget_id and a.alert_status == "active"]
        for a in active:
            a.alert_status = "resolved"
        return len(active)

    def all(self) -> list[BudgetAlert]:
        return list(self._rows)

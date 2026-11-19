"""In-memory implementations of the shared repository interfaces, for tests."""
from __future__ import annotations

import copy

from carewise.domain.models import CategoryBudget, FSAAccount
from carewise.domain.repositories import AlertRepository, BudgetRepository, FSARepository

from .domain import BudgetAlert


class InMemoryFSARepository(FSARepository):
    def __init__(self, accounts: list[FSAAccount] | None = None) -> None:
        self._accounts = {a.account_id: a for a in (accounts or [])}

    def find_account(self, account_id):
        return self._accounts.get(account_id)

    def find_accounts_for_user(self, user_id):
        return [a for a in self._accounts.values() if a.user_id == user_id]

    def find_user(self, user_id):
        return None   # this fake holds accounts only, no User records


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

    def delete(self, budget_id):
        return self._rows.pop(budget_id, None) is not None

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

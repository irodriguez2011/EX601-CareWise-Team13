"""Repository abstractions (domain) and in-memory fakes for tests (A1 design, Part 3)."""
from __future__ import annotations

from abc import ABC, abstractmethod

from carewise.domain.models import CategoryBudget
from carewise.domain.repositories import BudgetRepository

from .domain import EligibleProduct, ProductCatalog


class ProductRepository(ABC):
    @abstractmethod
    def load_catalog(self) -> ProductCatalog: ...


class InMemoryProductRepository(ProductRepository):
    """Builds a fresh catalog on every load, the way a JSON or database read would."""

    def __init__(self, rows: list[dict]):
        self._rows = rows

    def load_catalog(self) -> ProductCatalog:
        return ProductCatalog([EligibleProduct(**row) for row in self._rows])


class InMemoryBudgetRepository(BudgetRepository):
    def __init__(self, budgets: list[CategoryBudget]):
        self._budgets = {b.budget_id: b for b in budgets}
        self.save_count = 0

    def find_by_id(self, budget_id: str) -> CategoryBudget | None:
        return self._budgets.get(budget_id)

    def save(self, budget: CategoryBudget) -> CategoryBudget:
        self._budgets[budget.budget_id] = budget
        self.save_count += 1
        return budget

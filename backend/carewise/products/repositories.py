"""Repository abstractions (domain) and in-memory fakes for tests (A1 design, Part 3)."""
from __future__ import annotations

from abc import ABC, abstractmethod

from .domain import CategoryBudget, EligibleProduct, ProductCatalog


class ProductRepository(ABC):
    @abstractmethod
    def load_catalog(self) -> ProductCatalog: ...


class BudgetRepository(ABC):
    @abstractmethod
    def find_by_id(self, budget_id: str) -> CategoryBudget: ...

    @abstractmethod
    def save(self, budget: CategoryBudget) -> None: ...


class InMemoryProductRepository(ProductRepository):
    """Builds a fresh catalog on every load, the way a JSON or database read would."""

    def __init__(self, rows: list[dict]):
        self._rows = rows

    def load_catalog(self) -> ProductCatalog:
        return ProductCatalog([EligibleProduct(**row) for row in self._rows])


class InMemoryBudgetRepository(BudgetRepository):
    def __init__(self, budgets: list[CategoryBudget]):
        self._budgets = {b.id: b for b in budgets}
        self.save_count = 0

    def find_by_id(self, budget_id: str) -> CategoryBudget:
        return self._budgets[budget_id]

    def save(self, budget: CategoryBudget) -> None:
        self._budgets[budget.id] = budget
        self.save_count += 1

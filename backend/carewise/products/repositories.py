"""Repository abstractions (domain) and in-memory fakes for tests (A1 design, Part 3),
plus the JSON catalog and plan store used by the MVP Products page (ADR-0003)."""
from __future__ import annotations

import json
from abc import ABC, abstractmethod
from decimal import Decimal
from pathlib import Path

from carewise.domain.models import CategoryBudget, SpendingCategory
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


# ---- MVP Products page (ADR-0003) ---------------------------------------------------

class JsonProductRepository(ProductRepository):
    """The product catalog from a JSON file: mock data until a products table exists.

    Prices are read as text and turned into Decimal, never float, so totals stay exact
    to the cent (A2 Part 4, gap 2). The file is read once; every load builds new
    product objects, like a database read would.
    """

    def __init__(self, file_path: str | Path):
        self._file_path = Path(file_path)
        self._rows: list[dict] | None = None

    def _read_rows(self) -> list[dict]:
        if self._rows is None:
            self._rows = json.loads(self._file_path.read_text(encoding="utf-8"))["products"]
        return self._rows

    def load_catalog(self) -> ProductCatalog:
        return ProductCatalog([
            EligibleProduct(
                id=row["product_id"], name=row["name"], description=row["description"],
                price=Decimal(str(row["price"])),
                category=SpendingCategory(row["category_id"], row["category_name"]),
                fsa_eligible=bool(row["fsa_eligible"]),
            )
            for row in self._read_rows()
        ])


class PlannedPurchaseStore(ABC):
    """Where each budget's plan is kept: (product_id, quantity) lines per budget_id.

    Only ids and quantities are stored. Prices come from the catalog and every total is
    calculated, so nothing derived is ever saved (Checkpoint 1, ADR-003).
    """

    @abstractmethod
    def load(self, budget_id: str) -> list[tuple[str, int]]: ...

    @abstractmethod
    def save(self, budget_id: str, lines: list[tuple[str, int]]) -> None: ...


class InMemoryPlannedPurchaseStore(PlannedPurchaseStore):
    """MVP store: kept while the API process runs; lost on restart (ADR-0003). A database
    version (a planned_purchases table) can replace it without changing the page."""

    def __init__(self) -> None:
        self._lines: dict[str, list[tuple[str, int]]] = {}

    def load(self, budget_id: str) -> list[tuple[str, int]]:
        return list(self._lines.get(budget_id, []))

    def save(self, budget_id: str, lines: list[tuple[str, int]]) -> None:
        self._lines[budget_id] = list(lines)

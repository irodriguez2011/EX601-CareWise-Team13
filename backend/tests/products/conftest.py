from datetime import date
from decimal import Decimal

import pytest

from carewise.domain.models import CategoryBudget, SpendingCategory
from carewise.products.controllers import BudgetPlanningController
from carewise.products.domain import EligibleProduct
from carewise.products.repositories import InMemoryBudgetRepository, InMemoryProductRepository

# Same category ids and names as sql/account.sql
DENTAL = SpendingCategory("c-dental", "Dental")
VISION = SpendingCategory("c-vision", "Vision")
FIRST_AID = SpendingCategory("c-firstaid", "First aid")

CATALOG_ROWS = [
    dict(id="p-brush", name="Electric toothbrush", description="Rechargeable, dental",
         price=Decimal("49.99"), category=DENTAL, fsa_eligible=True),
    dict(id="p-floss", name="Water flosser", description="Cordless, dental",
         price=Decimal("19.99"), category=DENTAL, fsa_eligible=True),
    dict(id="p-whiten", name="Whitening strips", description="Cosmetic, dental",
         price=Decimal("29.99"), category=DENTAL, fsa_eligible=False),
    dict(id="p-lens", name="Contact lens solution", description="Saline, vision",
         price=Decimal("12.50"), category=VISION, fsa_eligible=True),
    dict(id="p-bandage", name="Adhesive bandage", description="Single, first aid",
         price=Decimal("0.01"), category=FIRST_AID, fsa_eligible=True),
]


def make_product(product_id: str) -> EligibleProduct:
    """A fresh instance every call, like a new read from JSON or a database."""
    row = next(r for r in CATALOG_ROWS if r["id"] == product_id)
    return EligibleProduct(**row)


@pytest.fixture
def budget() -> CategoryBudget:
    return CategoryBudget("b-dental", "FSA001", DENTAL, Decimal("100.00"), Decimal("75"),
                          date(2026, 1, 1), date(2026, 12, 31))


@pytest.fixture
def planning(budget):
    budgets = InMemoryBudgetRepository([budget])
    controller = BudgetPlanningController(InMemoryProductRepository(CATALOG_ROWS), budgets)
    return controller, budget, budgets

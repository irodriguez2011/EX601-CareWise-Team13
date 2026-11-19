"""Overspent budgets: "remaining" stays at $0 (DASH-ADR-016) and every page also gets
over_by, how far spending went past the budget, so it can show an explicit alert.

Read-only GET requests on the committed JSON data (Linda Chen, FSA005: Dental $850 of $500).
"""
from datetime import date
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from carewise.domain.models import CategoryBudget, SpendingCategory
from carewise.presentation import api

LINDA, MARIA = "u00456781", "u00122344"
AS_OF = "2026-10-16"


@pytest.fixture
def client():
    return TestClient(api.app)


def _dental(budgets, key="category"):
    return next(b for b in budgets if b[key] == "Dental")


@pytest.mark.parametrize("spent, over", [("850", "350"), ("500", "0"), ("120", "0"), ("500.01", "0.01")])
def test_over_budget_amount(spent, over):
    budget = CategoryBudget("b", "a", SpendingCategory("c-dental", "Dental"), Decimal("500"),
                            Decimal("75"), date(2026, 1, 1), date(2026, 12, 31))
    assert budget.over_budget_amount(Decimal(spent)) == Decimal(over)
    assert budget.calculate_remaining(Decimal(spent)) >= 0


def test_dashboard_sends_over_by_with_zero_remaining(client):
    data = client.get("/api/dashboard", params={"user_id": LINDA, "account_id": "FSA005",
                                                 "as_of": AS_OF}).json()
    dental = _dental(data["budgets"])
    assert (dental["remaining"], dental["exceeded"], dental["over_by"]) == (0.0, True, 350.0)
    assert all(b["remaining"] >= 0 for b in data["budgets"])


def test_dashboard_over_by_is_zero_when_not_exceeded(client):
    data = client.get("/api/dashboard", params={"user_id": MARIA, "account_id": "FSA001",
                                                 "as_of": AS_OF}).json()
    assert all(b["over_by"] == 0.0 and not b["exceeded"] for b in data["budgets"])


def test_budget_setup_sends_over_by(client):
    data = client.get("/api/budget-setup", params={"user_id": LINDA, "account_id": "FSA005",
                                                    "as_of": AS_OF}).json()
    dental = _dental(data["budgets"])
    assert (dental["remaining"], dental["over_by"]) == (0.0, 350.0)


def test_products_page_sends_exceeded_and_over_by(client):
    data = client.get("/api/products/page", params={"user_id": LINDA, "account_id": "FSA005",
                                                     "budget_id": "b-fsa005-dental"}).json()
    budget = data["budget"]
    assert (budget["remaining"], budget["exceeded"], budget["over_by"]) == ("0.00", True, "350.00")
    assert budget["left_after_plan"] == "0.00"

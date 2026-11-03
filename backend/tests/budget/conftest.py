from datetime import date
from decimal import Decimal

import pytest

from carewise.budget.repositories import (InMemoryAlertRepository, InMemoryBudgetRepository,
                                  InMemoryFSARepository)
from carewise.budget.domain import CategoryBudget, FSAAccount, SpendingCategory
from carewise.budget.services import BudgetService

D = Decimal
TODAY = date(2026, 10, 30)
OWNER = "u-nathan"
STRANGER = "u-other"
ACCOUNT = "acct-1"
DENTAL = SpendingCategory("cat-dental", "Dental")
VISION = SpendingCategory("cat-vision", "Vision")
PLAN_START, PLAN_END = date(2026, 1, 1), date(2026, 12, 31)


@pytest.fixture
def budgets():
    return InMemoryBudgetRepository()


@pytest.fixture
def alerts():
    return InMemoryAlertRepository()


@pytest.fixture
def service(budgets, alerts):
    accounts = InMemoryFSARepository([FSAAccount(ACCOUNT, {OWNER})])
    return BudgetService(accounts, budgets, alerts, today=lambda: TODAY)


@pytest.fixture
def dental_400_at_75():
    """$400 Dental budget, alert at 75% -> threshold amount $300.00."""
    return CategoryBudget(ACCOUNT, DENTAL, D("400.00"), D("75"), PLAN_START, PLAN_END,
                          budget_id="b-dental")

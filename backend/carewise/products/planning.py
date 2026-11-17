"""Left after plan and "how many still fit" (ADR-0003, Option B).

Both are derived, never stored. They only read CategoryBudget's existing public methods,
so "remaining" keeps its transactions-only meaning on the dashboard and in alerts.
"""
from __future__ import annotations

from decimal import Decimal

from carewise.domain.models import CategoryBudget


def left_after_plan(budget: CategoryBudget, amount_spent: Decimal) -> Decimal:
    """Remaining (budget - spent) minus total planned. Negative when the plan goes past
    the budget: shown, never blocked (A2 U9)."""
    return budget.calculate_remaining(amount_spent) - budget.calculate_total_planned()


def max_quantity_that_fits(price: Decimal, left: Decimal) -> int | None:
    """Largest quantity with price x quantity <= left. None: no limit (free item)."""
    if price <= 0:
        return None
    if left <= 0:
        return 0
    return int(left // price)

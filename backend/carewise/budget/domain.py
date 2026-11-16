"""Domain layer for the Category budgets slice (Nathan Bui): budget alerts.

CategoryBudget, SpendingCategory, Transaction and FSAAccount are the shared
classes in carewise.domain.models (one model for all three slices).
Money is Decimal; the alert threshold is a percent in (0, 100].
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from enum import Enum

from carewise.domain.models import next_id


class AlertType(Enum):
    THRESHOLD_REACHED = "threshold_reached"
    EXCEEDED = "exceeded"


@dataclass
class BudgetAlert:
    budget_id: str
    alert_type: AlertType
    alert_date: date
    amount_spent: Decimal
    alert_status: str = "active"
    alert_id: str = field(default_factory=lambda: next_id("alert"))

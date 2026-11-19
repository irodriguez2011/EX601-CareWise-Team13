"""DashboardViewModel: a Dashboard view that collects what the controller shows
and turns it into plain data for the API (and so for the React page)."""
from decimal import Decimal

from carewise.domain.models import (
    BalanceType, CategoryBudget, DeadlineNotification, PlanYear, over_limit_message,
)


def _money(value: Decimal) -> float:
    return float(value)


class DashboardViewModel:
    def __init__(self) -> None:
        self._data: dict = {
            "plan_year": None, "balance": None, "balance_type": None,
            "grace_balance": None, "deadline_notice": None, "over_limit_notices": [],
            "budgets": [], "history": [],
        }

    def _note_over_limit(self, plan_year: PlanYear, amount_spent: Decimal) -> None:
        message = over_limit_message(plan_year, amount_spent)
        if message:
            self._data["over_limit_notices"].append(message)

    def show_notification(self, notice: DeadlineNotification | None) -> None:
        self._data["deadline_notice"] = notice.build_message() if notice else None

    def show_balance(self, plan_year: PlanYear, amount_spent: Decimal,
                     balance_type: BalanceType) -> None:
        self._data["plan_year"] = plan_year.year
        self._data["balance_type"] = balance_type.value
        self._data["balance"] = {
            "total": _money(plan_year.total_amount),
            "spent": _money(amount_spent),
            "remaining": _money(plan_year.calculate_remaining(amount_spent)),
        }
        self._note_over_limit(plan_year, amount_spent)

    def show_grace_balance(self, plan_year: PlanYear, amount_spent: Decimal) -> None:
        self._data["grace_balance"] = {
            "plan_year": plan_year.year,
            "total": _money(plan_year.total_amount),
            "spent": _money(amount_spent),
            "remaining": _money(plan_year.calculate_remaining(amount_spent)),
        }
        self._note_over_limit(plan_year, amount_spent)

    def show_budgets(self, budgets: list[CategoryBudget],
                     amounts_spent: dict[str, Decimal]) -> None:
        self._data["budgets"] = [
            {
                "budget_id": b.budget_id, "category": b.category.category_name,
                "amount": _money(b.budget_amount),
                "spent": _money(amounts_spent[b.budget_id]),
                "remaining": _money(b.calculate_remaining(amounts_spent[b.budget_id])),
                "alert_threshold": _money(b.alert_threshold),
                "threshold_reached": b.is_threshold_reached(amounts_spent[b.budget_id]),
                "exceeded": b.is_exceeded(amounts_spent[b.budget_id]),
                "over_by": _money(b.over_budget_amount(amounts_spent[b.budget_id])),
            }
            for b in budgets
        ]

    def show_history(self, plan_years: list[PlanYear],
                     amounts_spent: dict[str, Decimal]) -> None:
        self._data["history"] = [
            {
                "year": p.year, "total": _money(p.total_amount),
                "spent": _money(amounts_spent[p.plan_year_id]),
                "remaining": _money(p.calculate_remaining(amounts_spent[p.plan_year_id])),
                "over_limit": p.over_limit_amount(amounts_spent[p.plan_year_id]) > 0,
            }
            for p in plan_years
        ]

    def to_dict(self) -> dict:
        return dict(self._data)

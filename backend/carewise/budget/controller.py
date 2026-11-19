"""BudgetController (Checkpoint 1): what the Budget setup page needs from the backend.

The dashboard links to /budget-setup?user_id=...&account_id=...&year=..., and the page
opens with show_setup_options(user_id, account_id, year). Creating and changing a
budget go through BudgetService, which owns authorization and the budget rules
(R1-R5, I1-I4); this class only picks the plan year, looks up the category and turns
domain objects into plain data for the API.
"""
from __future__ import annotations

from datetime import date
from decimal import Decimal

from carewise.domain.models import (
    CategoryBudget, FSAAccount, PlanYear, PlanYearClosedError, PlanYearNotFoundError,
    SpendingCategory,
)
from carewise.domain.repositories import FSARepository
from carewise.domain.spending_service import SpendingService

from .services import BudgetService

# Same ids and names as sql/account.sql (spending_categories). The JSON cache has no
# category list of its own, so the page's choices come from here.
SPENDING_CATEGORIES = (
    SpendingCategory("c-dental", "Dental"),
    SpendingCategory("c-vision", "Vision"),
    SpendingCategory("c-rx", "Prescriptions"),
    SpendingCategory("c-devices", "Medical devices"),
    SpendingCategory("c-mental", "Mental health"),
    SpendingCategory("c-firstaid", "First aid"),
    SpendingCategory("c-other", "Other"),
)


def _money(value: Decimal) -> float:
    return float(value)   # same as DashboardViewModel, so both pages read alike


class BudgetController:
    def __init__(self, accounts: FSARepository, service: BudgetService,
                 spending: SpendingService, today=date.today) -> None:
        self._accounts = accounts
        self._service = service
        self._spending = spending
        self._today = today

    def show_setup_options(self, user_id: str, account_id: str,
                           year: int | None = None) -> dict:
        account = self._load_account(user_id, account_id)
        plan_year = self._select_plan_year(account, year)
        return {
            "account": {"account_id": account.account_id,
                        "account_number": account.account_number},
            # editable: False for a history year (it has ended); its budgets are read-only
            "plan_year": {**_plan_year_dict(plan_year),
                          "editable": not plan_year.has_ended(self._today())},
            "plan_years": sorted((p.year for p in account.plan_years), reverse=True),
            "categories": [{"category_id": c.category_id, "category_name": c.category_name}
                           for c in SPENDING_CATEGORIES],
            "budgets": [self._budget_dict(b) for b in plan_year.budgets],
        }

    def create_budget(self, user_id: str, account_id: str, year: int | None,
                      category_id: str, amount: Decimal, alert_threshold: Decimal,
                      start_date: date | None = None, end_date: date | None = None) -> dict:
        account = self._load_account(user_id, account_id)
        plan_year = self._select_plan_year(account, year)
        if plan_year.has_ended(self._today()):        # history years are read-only
            end = plan_year.end_date
            raise PlanYearClosedError(
                f"History year budgets can't be created. The {plan_year.year} plan year "
                f"ended on {end:%b} {end.day}, {end.year}.")
        start = start_date or plan_year.start_date      # default: the whole plan year
        end = end_date or plan_year.end_date
        if start < plan_year.start_date or end > plan_year.end_date:   # BUDGET-ADR-001
            raise ValueError(
                f"budget period must lie inside the {plan_year.year} plan year "
                f"({plan_year.start_date} to {plan_year.end_date})")
        budget = self._service.create_budget(user_id, account_id, _category(category_id),
                                             amount, alert_threshold, start, end)
        return self._budget_dict(budget)

    def update_budget(self, user_id: str, budget_id: str, amount: Decimal,
                      alert_threshold: Decimal) -> dict:
        return self._budget_dict(
            self._service.update_budget(user_id, budget_id, amount, alert_threshold))

    def delete_budget(self, user_id: str, budget_id: str) -> dict:
        budget = self._service.delete_budget(user_id, budget_id)
        return {"budget_id": budget.budget_id, "category": budget.category.category_name}

    # --- helpers -----------------------------------------------------------

    def _load_account(self, user_id: str, account_id: str) -> FSAAccount:
        account = self._accounts.find_account(account_id)
        if account is None or not account.is_managed_by(user_id):   # same rule as BudgetService
            raise PermissionError("user may not manage budgets for this account")
        return account

    def _select_plan_year(self, account: FSAAccount, year: int | None) -> PlanYear:
        if year is None:
            plan_year = account.get_current_plan_year(self._today())
        else:
            plan_year = next((p for p in account.plan_years if p.year == year), None)
        if plan_year is None:
            raise PlanYearNotFoundError(f"no {year or 'current'} plan year for {account.account_id}")
        return plan_year

    def _budget_dict(self, budget: CategoryBudget) -> dict:
        spent = self._spending.get_budget_spent(budget)     # never stored (I2)
        return {
            "budget_id": budget.budget_id,
            "category_id": budget.category.category_id,
            "category": budget.category.category_name,
            "amount": _money(budget.budget_amount),
            "alert_threshold": _money(budget.alert_threshold),
            "threshold_amount": _money(budget.threshold_amount()),
            "start_date": budget.start_date.isoformat(),
            "end_date": budget.end_date.isoformat(),
            "spent": _money(spent),
            "remaining": _money(budget.calculate_remaining(spent)),
            "threshold_reached": budget.is_threshold_reached(spent),
            "exceeded": budget.is_exceeded(spent),
            "over_by": _money(budget.over_budget_amount(spent)),
        }


def _category(category_id: str) -> SpendingCategory:
    found = next((c for c in SPENDING_CATEGORIES if c.category_id == category_id), None)
    if found is None:
        raise ValueError(f"unknown spending category: {category_id}")
    return found


def _plan_year_dict(plan_year: PlanYear) -> dict:
    return {"plan_year_id": plan_year.plan_year_id, "year": plan_year.year,
            "start_date": plan_year.start_date.isoformat(),
            "end_date": plan_year.end_date.isoformat()}

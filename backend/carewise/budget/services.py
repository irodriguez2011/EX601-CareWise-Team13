"""BudgetService (Pure Fabrication): authorization, persistence order and alert creation."""
from __future__ import annotations

from datetime import date
from decimal import Decimal

from carewise.domain.models import CategoryBudget, PlanYearClosedError, SpendingCategory
from carewise.domain.repositories import AlertRepository, BudgetRepository, FSARepository

from .domain import AlertType, BudgetAlert


class BudgetService:
    def __init__(self, accounts: FSARepository, budgets: BudgetRepository,
                 alerts: AlertRepository, today=date.today) -> None:
        self._accounts = accounts
        self._budgets = budgets
        self._alerts = alerts
        self._today = today

    def _authorize(self, user_id: str, account_id: str) -> None:
        account = self._accounts.find_account(account_id)
        if account is None or not account.is_managed_by(user_id):
            raise PermissionError("user may not manage budgets for this account")

    def create_budget(self, user_id: str, account_id: str, category: SpendingCategory,
                      amount: Decimal, alert_threshold: Decimal,
                      start_date: date, end_date: date) -> CategoryBudget:
        self._authorize(user_id, account_id)                       # Rule 5 first
        budget = CategoryBudget(None, account_id, category, amount, alert_threshold,
                                start_date, end_date)              # Rules 1, 2; new id
        return self._budgets.save(budget)                          # save is last

    def _ensure_open(self, budget: CategoryBudget) -> None:
        """History years are read-only: once a plan year has ended, its budgets can't
        be edited or removed. A budget whose plan year can't be found is left open."""
        account = self._accounts.find_account(budget.account_id)
        plan_year = next((p for p in (account.plan_years if account else [])
                          if p.start_date <= budget.start_date
                          and budget.end_date <= p.end_date), None)
        if plan_year is not None and plan_year.has_ended(self._today()):
            raise PlanYearClosedError(
                f"History year budgets can't be edited. The {plan_year.year} plan year "
                f"ended on {plan_year.end_date:%b} {plan_year.end_date.day}, {plan_year.end_date.year}.")

    def update_budget(self, user_id: str, budget_id: str, amount: Decimal,
                      alert_threshold: Decimal) -> CategoryBudget:
        budget = self._budgets.find_by_id(budget_id)
        if budget is None:
            raise LookupError(f"budget {budget_id} not found")
        self._authorize(user_id, budget.account_id)
        self._ensure_open(budget)
        budget.update_budget(amount, alert_threshold)
        self._alerts.resolve_active(budget.budget_id)   # D2 fix: a changed budget starts a new crossing
        return self._budgets.save(budget)

    def delete_budget(self, user_id: str, budget_id: str) -> CategoryBudget:
        """Removes a budget the user no longer wants. Its spending is untouched: on the
        dashboard it counts as \"Not budgeted\" again."""
        budget = self._budgets.find_by_id(budget_id)
        if budget is None:
            raise LookupError(f"budget {budget_id} not found")
        self._authorize(user_id, budget.account_id)          # Rule 5 first
        self._ensure_open(budget)
        self._alerts.resolve_active(budget.budget_id)
        self._budgets.delete(budget.budget_id)
        return budget

    def evaluate_budget(self, budget: CategoryBudget,
                        amount_spent: Decimal) -> BudgetAlert | None:
        if amount_spent < 0:
            raise ValueError("amount spent cannot be negative")
        if budget.is_exceeded(amount_spent):
            alert_type = AlertType.EXCEEDED
        elif budget.is_threshold_reached(amount_spent):
            alert_type = AlertType.THRESHOLD_REACHED
        else:
            return None
        if self._already_alerted(budget, alert_type):     # I4: one alert per crossing
            return None
        alert = BudgetAlert(budget.budget_id, alert_type, self._today(), amount_spent)
        return self._alerts.save(alert)

    def _already_alerted(self, budget: CategoryBudget, alert_type: AlertType) -> bool:
        return any(a.alert_type is alert_type and a.alert_status == "active"
                   for a in self._alerts.find_for_budget(budget.budget_id))

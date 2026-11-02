"""DashboardController (GRASP: Controller). Entry point for the dashboard use case.

Coordinates only: it checks access, asks the services and entities for numbers
and hands them to a Dashboard view. It does no calculation of its own.
The clock is injected so tests and demos can fix "today".
"""
from datetime import date
from decimal import Decimal
from typing import Callable, Protocol

from carewise.domain.models import (
    AccountNotFoundError, BalanceType, CategoryBudget, DeadlineNotification, FSAAccount,
    PlanYear, PlanYearNotFoundError,
)
from carewise.domain.repositories import FSARepository
from carewise.domain.spending_service import SpendingService


class Dashboard(Protocol):
    """Display only (High Cohesion). One method per block of the page."""

    def show_notification(self, notice: DeadlineNotification | None) -> None: ...

    def show_balance(self, plan_year: PlanYear, amount_spent: Decimal,
                     balance_type: BalanceType) -> None: ...

    def show_budgets(self, budgets: list[CategoryBudget],
                     amounts_spent: dict[str, Decimal]) -> None: ...

    def show_history(self, plan_years: list[PlanYear],
                     amounts_spent: dict[str, Decimal]) -> None: ...


class DashboardController:
    def __init__(self, accounts: FSARepository, spending: SpendingService,
                 dashboard: Dashboard, today: Callable[[], date] = date.today):
        self._accounts = accounts
        self._spending = spending
        self._view = dashboard
        self._today = today

    # --- use cases (Section 6.3) -------------------------------------------

    def open_dashboard(self, user_id: str, account_id: str, year: int | None = None,
                       balance_type: BalanceType = BalanceType.REMAINING) -> None:
        self._check_balance_type(balance_type)
        account = self._load_account(user_id, account_id)
        plan_year = self._select_plan_year(account, year)
        history = account.get_history(as_of=self._today())
        spent = self._spent_by_plan_year(account, history + ([plan_year] if plan_year else []))
        self._show_notice(plan_year, spent)
        if plan_year is not None:
            self._view.show_balance(plan_year, spent[plan_year.plan_year_id], balance_type)
            self._show_budgets(plan_year)
        self._show_history(history, spent)

    def view_balance(self, user_id: str, account_id: str, year: int | None = None,
                     balance_type: BalanceType = BalanceType.REMAINING) -> None:
        self._check_balance_type(balance_type)
        account = self._load_account(user_id, account_id)
        plan_year = self._select_plan_year(account, year)
        if plan_year is not None:
            spent = self._spent_by_plan_year(account, [plan_year])
            self._view.show_balance(plan_year, spent[plan_year.plan_year_id], balance_type)

    def view_history(self, user_id: str, account_id: str) -> None:
        account = self._load_account(user_id, account_id)
        history = account.get_history(as_of=self._today())
        self._show_history(history, self._spent_by_plan_year(account, history))

    def view_deadline_notice(self, user_id: str, account_id: str) -> None:
        account = self._load_account(user_id, account_id)
        plan_year = account.get_current_plan_year(self._today())
        self._show_notice(plan_year, self._spent_by_plan_year(
            account, [plan_year] if plan_year else []))

    def view_budgets(self, user_id: str, account_id: str, year: int | None = None) -> None:
        account = self._load_account(user_id, account_id)
        plan_year = self._select_plan_year(account, year)
        if plan_year is not None:
            self._show_budgets(plan_year)

    # --- helpers -----------------------------------------------------------

    @staticmethod
    def _check_balance_type(balance_type: BalanceType) -> None:
        if not isinstance(balance_type, BalanceType):
            raise ValueError("balance_type must be a BalanceType")

    def _load_account(self, user_id: str, account_id: str) -> FSAAccount:
        account = self._accounts.find_account(account_id)
        if account is None:
            raise AccountNotFoundError(account_id)
        if not account.is_managed_by(user_id):
            raise PermissionError("user may not view this account")
        return account

    def _select_plan_year(self, account: FSAAccount, year: int | None) -> PlanYear | None:
        today = self._today()
        current = account.get_current_plan_year(today)
        if year is None:
            return current
        for candidate in [current, *account.get_history(as_of=today)]:
            if candidate is not None and candidate.year == year:
                return candidate
        raise PlanYearNotFoundError(year)

    def _spent_by_plan_year(self, account: FSAAccount,
                            plan_years: list[PlanYear]) -> dict[str, Decimal]:
        """Each plan year's spending is fetched once per request."""
        unique = {p.plan_year_id: p for p in plan_years}
        return {pid: self._spending.get_plan_year_spent(account.account_id, p)
                for pid, p in unique.items()}

    def _show_notice(self, plan_year: PlanYear | None, spent: dict[str, Decimal]) -> None:
        notice = None
        if plan_year is not None:
            remaining = plan_year.calculate_remaining(spent[plan_year.plan_year_id])
            candidate = DeadlineNotification()
            if candidate.evaluate(plan_year, remaining, self._today()):
                notice = candidate
        self._view.show_notification(notice)

    def _show_budgets(self, plan_year: PlanYear) -> None:
        self._view.show_budgets(
            plan_year.budgets,
            {b.budget_id: self._spending.get_budget_spent(b) for b in plan_year.budgets})

    def _show_history(self, history: list[PlanYear], spent: dict[str, Decimal]) -> None:
        self._view.show_history(history, {p.plan_year_id: spent[p.plan_year_id] for p in history})

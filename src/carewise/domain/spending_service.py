"""SpendingService (GRASP: Pure Fabrication + Low Coupling).

Fetches transactions, then asks the entity that owns the rule to calculate.
"""
from decimal import Decimal

from .models import CategoryBudget, PlanYear
from .repositories import TransactionRepository


class SpendingService:
    def __init__(self, transactions: TransactionRepository):
        self._transactions = transactions

    def get_plan_year_spent(self, account_id: str, plan_year: PlanYear) -> Decimal:
        found = self._transactions.find_for_period(
            account_id, plan_year.start_date, plan_year.end_date)
        # Rule 3 even if a repository returns more than it was asked for
        return plan_year.calculate_spent([t for t in found if t.account_id == account_id])

    def get_budget_spent(self, budget: CategoryBudget) -> Decimal:
        found = self._transactions.find_for_period(
            budget.account_id, budget.start_date, budget.end_date,
            budget.category.category_id)
        return budget.calculate_amount_spent(found)

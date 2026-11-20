"""ProductPageController: the Products page (FR-11, FR-14, FR-15, FR-16; ADR-0003).

It coordinates; the domain enforces the rules. Adding a product goes through the
A2-tested BudgetPlanningController and CategoryBudget.add_planned_purchase (I1-I4).

Ownership (ADR-0003, decided 2026-11-17): the same check as the dashboard,
account.is_managed_by(user_id), else PermissionError. The MVP has no login, so this
keeps each user_id to its own budgets; it does not prove who typed the id.
"""
from __future__ import annotations

from datetime import date
from decimal import Decimal

from carewise.domain.models import (
    AccountNotFoundError, CategoryBudget, FSAAccount, PlanYear, PlanYearClosedError,
)
from carewise.domain.repositories import BudgetRepository, FSARepository
from carewise.domain.spending_service import SpendingService

from .controllers import BudgetPlanningController
from .planning import left_after_plan, max_quantity_that_fits
from .repositories import PlannedPurchaseStore, ProductRepository


# Rule 3: most of one product a plan can hold. A plan is for the current plan year, and
# FSA purchases are meant for use in that year, so a line of 1,000,000 is a typo, not a plan.
MAX_QUANTITY = 99


class BudgetNotFoundError(LookupError):
    pass


class PlannedPurchaseNotFoundError(LookupError):
    """The product is not in this budget's plan (FR-16: nothing to change or remove)."""


def _money(value: Decimal) -> str:
    """Money leaves the backend as exact text ("42.03"), never float."""
    return f"{value:.2f}"


class _PlannedBudgetRepository(BudgetRepository):
    """Hands BudgetPlanningController the one budget this request already authorized,
    and keeps its plan in the PlannedPurchaseStore when it is saved."""

    def __init__(self, budget: CategoryBudget, plans: PlannedPurchaseStore):
        self._budget = budget
        self._plans = plans

    def find_by_id(self, budget_id: str) -> CategoryBudget | None:
        return self._budget if budget_id == self._budget.budget_id else None

    def save(self, budget: CategoryBudget) -> CategoryBudget:
        self._plans.save(budget.budget_id,
                         [(p.product.id, p.quantity) for p in budget.planned_purchases])
        return budget


class ProductPageController:
    def __init__(self, accounts: FSARepository, products: ProductRepository,
                 plans: PlannedPurchaseStore, spending: SpendingService, today=date.today):
        self._accounts = accounts
        self._today = today                 # injectable, like BudgetController, for tests
        self._products = products
        self._plans = plans
        self._spending = spending

    # ---- budget picker: which budgets can this user plan for? ----
    def list_budgets(self, user_id: str, as_of: date | None = None) -> list[dict]:
        """The budgets of each of the user's own accounts: the current plan year plus up to
        3 earlier years (the same history the dashboard offers, FR-02). Each entry says
        whether its year is the current one; earlier years are for looking back only.
        Sorted by account, current year first, then newest year, then category name.
        Only this user's accounts are searched, so no other user's budget can appear
        (same ownership rule as open_page)."""
        found = []
        for account in self._accounts.find_accounts_for_user(user_id):
            current = account.get_current_plan_year(as_of)
            years = ([current] if current else []) + account.get_history(as_of=as_of)
            for plan_year in years:
                for budget in plan_year.budgets:
                    found.append({
                        "account_id": account.account_id,
                        "account_number": account.account_number,
                        "budget_id": budget.budget_id,
                        "category_id": budget.category.category_id,
                        "category_name": budget.category.category_name,
                        "year": plan_year.year,
                        "current": plan_year is current,
                    })
        return sorted(found, key=lambda b: (b["account_id"], not b["current"], -b["year"],
                                            b["category_name"]))

    # ---- FR-11, FR-15: open the page for a budget ----
    def open_page(self, user_id: str, account_id: str, budget_id: str) -> dict:
        account, plan_year, budget = self._load(user_id, account_id, budget_id)
        return self._page(account, plan_year, budget)

    # ---- rules checked before any change to a plan (all three raise ValueError -> 400) ----
    def _check_open(self, plan_year: PlanYear, as_of: date | None) -> None:
        """Rule 2: a plan year that has ended is history; its plans can't change.
        Same rule and error as Budget setup (PlanYear.has_ended)."""
        if plan_year.has_ended(as_of or self._today()):
            end = plan_year.end_date
            raise PlanYearClosedError(
                f"The {plan_year.year} plan year ended on {end:%b} {end.day}, {end.year}. "
                f"Plans can only be changed for the current plan year.")

    def _check_category(self, budget: CategoryBudget, product_id: str) -> None:
        """Rule 1: a budget only plans products of its own category. Spending is matched
        to a budget by category_id, so a Vision product in a Dental plan would be counted
        against the wrong budget. (Unknown products are left to the domain's own error.)"""
        product = self._products.load_catalog().find_product_by_id(product_id)
        if product is not None and product.category.category_id != budget.category.category_id:
            raise ValueError(
                f"{product.name} is a {product.category.category_name} product. It can't be "
                f"added to a {budget.category.category_name} budget.")

    @staticmethod
    def _check_max(quantity: int) -> None:
        """Rule 3: never more than MAX_QUANTITY of one product in a plan."""
        if quantity > MAX_QUANTITY:
            raise ValueError(f"You can plan at most {MAX_QUANTITY} of one product.")

    # ---- FR-14: add a product with a quantity ----
    def add_product(self, user_id: str, account_id: str, budget_id: str,
                    product_id: str, quantity: int, as_of: date | None = None) -> dict:
        account, plan_year, budget = self._load(user_id, account_id, budget_id)
        self._check_open(plan_year, as_of)
        self._check_category(budget, product_id)
        before = {p.product.id: p.quantity for p in budget.planned_purchases}
        self._check_max(before.get(product_id, 0) + quantity)     # the merged total counts
        purchase = self._planning(budget).add_product_to_budget(budget_id, product_id, quantity)
        page = self._page(account, plan_year, budget)
        name = purchase.product.name
        if product_id in before:
            page["message"] = (f"{name} was already in this budget. Quantity increased "
                               f"from {before[product_id]} to {purchase.quantity}.")
        else:
            page["message"] = f"Added {name} × {quantity} to this budget."
        return page

    # ---- FR-16: change the quantity of a planned product, or remove it ----
    # The plan is stored as (product_id, quantity) lines and purchase ids are new on every
    # load, so the page names a planned purchase by its product. The change itself goes
    # through BudgetPlanningController, so the domain rules (quantity >= 1) still apply.
    def change_quantity(self, user_id: str, account_id: str, budget_id: str,
                        product_id: str, quantity: int, as_of: date | None = None) -> dict:
        account, plan_year, budget = self._load(user_id, account_id, budget_id)
        self._check_open(plan_year, as_of)
        purchase = self._planned(budget, product_id)
        self._check_max(quantity)
        self._planning(budget).update_planned_quantity(budget_id, purchase.id, quantity)
        return self._page(account, plan_year, budget)    # no message: the new number shows it

    def remove_product(self, user_id: str, account_id: str, budget_id: str,
                       product_id: str, as_of: date | None = None) -> dict:
        account, plan_year, budget = self._load(user_id, account_id, budget_id)
        self._check_open(plan_year, as_of)
        purchase = self._planned(budget, product_id)
        self._planning(budget).remove_planned_purchase(budget_id, purchase.id)
        page = self._page(account, plan_year, budget)
        page["message"] = f"Removed {purchase.product.name} from this budget."
        return page

    def _planning(self, budget: CategoryBudget) -> BudgetPlanningController:
        return BudgetPlanningController(self._products,
                                        _PlannedBudgetRepository(budget, self._plans))

    @staticmethod
    def _planned(budget: CategoryBudget, product_id: str):
        for purchase in budget.planned_purchases:
            if purchase.product.id == product_id:
                return purchase
        raise PlannedPurchaseNotFoundError(product_id)

    # ---- loading: account -> ownership -> budget -> its plan ----
    def _load(self, user_id: str, account_id: str,
              budget_id: str) -> tuple[FSAAccount, PlanYear, CategoryBudget]:
        account = self._accounts.find_account(account_id)
        if account is None:
            raise AccountNotFoundError(account_id)
        if not account.is_managed_by(user_id):
            raise PermissionError("user may not view this account")
        for plan_year in account.plan_years:
            for stored in plan_year.budgets:
                if stored.budget_id == budget_id:
                    return account, plan_year, self._with_plan(stored)
        raise BudgetNotFoundError(budget_id)

    def _with_plan(self, stored: CategoryBudget) -> CategoryBudget:
        """A fresh copy of the budget with its saved plan added back through the domain
        (so I1-I4 hold on load too). The copy keeps the repository's own object untouched,
        so loading the page twice never doubles the plan."""
        budget = CategoryBudget(stored.budget_id, stored.account_id, stored.category,
                                stored.budget_amount, stored.alert_threshold,
                                stored.start_date, stored.end_date)
        catalog = self._products.load_catalog()
        for product_id, quantity in self._plans.load(stored.budget_id):
            product = catalog.find_product_by_id(product_id)
            if product is not None:          # a product removed from the catalog drops out
                budget.add_planned_purchase(product, quantity)
        return budget

    # ---- the page data (every number calculated here, none stored) ----
    def _page(self, account: FSAAccount, plan_year: PlanYear, budget: CategoryBudget) -> dict:
        spent = self._spending.get_budget_spent(budget)
        left = left_after_plan(budget, spent)
        catalog = self._products.load_catalog()
        return {
            "account": {"account_id": account.account_id,
                        "account_number": account.account_number},
            "budget": {
                "budget_id": budget.budget_id,
                "category_id": budget.category.category_id,
                "category_name": budget.category.category_name,
                "year": plan_year.year,
                "amount": _money(budget.budget_amount),
                "spent": _money(spent),
                "remaining": _money(budget.calculate_remaining(spent)),
                "exceeded": budget.is_exceeded(spent),
                "over_by": _money(budget.over_budget_amount(spent)),
                "planned": _money(budget.calculate_total_planned()),
                "left_after_plan": _money(left),
            },
            "products": [
                {
                    "product_id": p.id, "name": p.name, "description": p.description,
                    "price": _money(p.get_price()),
                    "max_quantity_that_fits": max_quantity_that_fits(p.get_price(), left),
                }
                for p in catalog.filter_by_category(budget.category.category_id)
            ],
            "planned_purchases": [
                {
                    "purchase_id": pp.id, "product_id": pp.product.id, "name": pp.product.name,
                    "price": _money(pp.product.get_price()), "quantity": pp.quantity,
                    "estimated_cost": _money(pp.calculate_estimated_cost()),
                }
                for pp in budget.planned_purchases
            ],
        }

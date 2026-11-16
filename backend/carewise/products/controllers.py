"""Presentation-layer controllers (A1 design, Part 3). They coordinate; the domain enforces rules."""
from __future__ import annotations

from carewise.domain.models import CategoryBudget
from carewise.domain.repositories import BudgetRepository

from .domain import EligibleProduct, PlannedPurchase
from .repositories import ProductRepository


class ProductBrowseController:
    def __init__(self, products: ProductRepository):
        self._products = products

    def search_products(self, keyword: str) -> list[EligibleProduct]:
        return self._products.load_catalog().search_products(keyword)

    def filter_by_category(self, category_id: str) -> list[EligibleProduct]:
        return self._products.load_catalog().filter_by_category(category_id)


class BudgetPlanningController:
    def __init__(self, products: ProductRepository, budgets: BudgetRepository):
        self._products = products
        self._budgets = budgets

    def _load_budget(self, budget_id: str) -> CategoryBudget:
        budget = self._budgets.find_by_id(budget_id)
        if budget is None:
            raise LookupError(f"Unknown budget: {budget_id}")
        return budget

    def add_product_to_budget(self, budget_id: str, product_id: str, quantity: int) -> PlannedPurchase:
        product = self._products.load_catalog().find_product_by_id(product_id)
        if product is None:
            raise ValueError(f"Unknown product: {product_id}")
        budget = self._load_budget(budget_id)
        purchase = budget.add_planned_purchase(product, quantity)
        self._budgets.save(budget)
        return purchase

    def update_planned_quantity(self, budget_id: str, purchase_id: str, new_quantity: int) -> None:
        budget = self._load_budget(budget_id)
        purchase = budget.find_planned_purchase(purchase_id)
        if purchase is None:
            raise ValueError(f"Unknown planned purchase: {purchase_id}")
        purchase.update_quantity(new_quantity)
        self._budgets.save(budget)

    def remove_planned_purchase(self, budget_id: str, purchase_id: str) -> None:
        budget = self._load_budget(budget_id)
        budget.remove_planned_purchase(purchase_id)
        self._budgets.save(budget)

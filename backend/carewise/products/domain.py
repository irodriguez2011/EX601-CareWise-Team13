"""Domain layer for the Browse FSA-eligible products slice (A1 design, Part 3).

Planned purchases live in the shared CategoryBudget (carewise.domain.models), and
products use the shared SpendingCategory, so filtering, budgets and transactions
match on the same category_id.
"""
from __future__ import annotations

import uuid
from decimal import Decimal

from carewise.domain.models import SpendingCategory


class EligibleProduct:
    def __init__(self, id: str, name: str, description: str, price: Decimal,
                 category: SpendingCategory, fsa_eligible: bool):
        self._id = id
        self._name = name
        self._description = description
        self._price = price
        self._category = category
        self._fsa_eligible = fsa_eligible

    @property
    def id(self) -> str:
        return self._id

    @property
    def name(self) -> str:
        return self._name

    @property
    def description(self) -> str:
        return self._description

    @property
    def category(self) -> SpendingCategory:
        return self._category

    def get_details(self) -> str:
        return f"{self._name}: {self._description}"

    def get_price(self) -> Decimal:
        return self._price

    def is_fsa_eligible(self) -> bool:
        return self._fsa_eligible


class ProductCatalog:
    def __init__(self, products: list[EligibleProduct]):
        self._products = list(products)

    def search_products(self, keyword: str) -> list[EligibleProduct]:
        needle = keyword.strip().lower()
        return [p for p in self._products
                if p.is_fsa_eligible() and needle in p.get_details().lower()]

    def filter_by_category(self, category_id: str) -> list[EligibleProduct]:
        return [p for p in self._products
                if p.is_fsa_eligible() and p.category.category_id == category_id]

    def find_product_by_id(self, product_id: str) -> EligibleProduct | None:
        for product in self._products:
            if product.id == product_id:
                return product
        return None


class PlannedPurchase:
    def __init__(self, product: EligibleProduct, quantity: int):
        if quantity < 1:
            raise ValueError("Quantity must be at least 1.")
        self.id = uuid.uuid4().hex
        self.product = product
        self.quantity = quantity

    def calculate_estimated_cost(self) -> Decimal:
        return self.product.get_price() * self.quantity

    def update_quantity(self, new_quantity: int) -> None:
        if new_quantity < 1:
            raise ValueError("Quantity must be at least 1. Remove the purchase instead.")
        self.quantity = new_quantity


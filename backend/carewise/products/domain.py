"""Domain layer for the Browse FSA-eligible products slice (A1 design, Part 3)."""
from __future__ import annotations

import uuid
from decimal import Decimal


class EligibleProduct:
    def __init__(self, id: str, name: str, description: str, price: Decimal,
                 category: str, fsa_eligible: bool):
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
    def category(self) -> str:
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

    def filter_by_category(self, category: str) -> list[EligibleProduct]:
        return [p for p in self._products
                if p.is_fsa_eligible() and p.category == category]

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


class CategoryBudget:
    def __init__(self, id: str, category: str, spending_limit: Decimal):
        self._id = id
        self._category = category
        self._spending_limit = spending_limit
        self._planned_purchases: list[PlannedPurchase] = []

    @property
    def id(self) -> str:
        return self._id

    @property
    def planned_purchases(self) -> tuple[PlannedPurchase, ...]:
        return tuple(self._planned_purchases)

    def add_planned_purchase(self, product: EligibleProduct, quantity: int) -> PlannedPurchase:
        if not product.is_fsa_eligible():
            raise ValueError("Only FSA-eligible products can be added.")
        # A2 D1: checked here too, so the merge path cannot add 0 or a negative amount.
        if quantity < 1:
            raise ValueError("Quantity must be at least 1.")
        for purchase in self._planned_purchases:
            # A2 D2: compare ids, since each catalog load builds new product objects.
            if purchase.product.id == product.id:
                purchase.update_quantity(purchase.quantity + quantity)
                return purchase
        new_purchase = PlannedPurchase(product, quantity)
        self._planned_purchases.append(new_purchase)
        return new_purchase

    def find_planned_purchase(self, purchase_id: str) -> PlannedPurchase | None:
        for purchase in self._planned_purchases:
            if purchase.id == purchase_id:
                return purchase
        return None

    def remove_planned_purchase(self, purchase_id: str) -> None:
        self._planned_purchases = [p for p in self._planned_purchases if p.id != purchase_id]

    def calculate_total_planned(self) -> Decimal:
        return sum((p.calculate_estimated_cost() for p in self._planned_purchases), Decimal("0"))

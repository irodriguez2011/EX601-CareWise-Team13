"""The mock catalog (products/catalog.json) loaded through JsonProductRepository.

Prices must arrive as exact Decimal (A2 Part 4, gap 2) and categories must use the
shared ids, or filtering by a budget's category silently shows nothing.
"""
from decimal import Decimal
from pathlib import Path

import carewise.products
from carewise.products.repositories import JsonProductRepository

DEFAULT_CATALOG = Path(carewise.products.__file__).with_name("catalog.json")

SHARED_CATEGORY_IDS = {"c-dental", "c-vision", "c-rx", "c-devices", "c-firstaid",
                       "c-mental", "c-other"}     # sql/account.sql


def products():
    return JsonProductRepository(DEFAULT_CATALOG).load_catalog()._products


def test_prices_are_exact_decimals():
    prices = {p.id: p.get_price() for p in products()}
    assert all(isinstance(price, Decimal) for price in prices.values())
    assert prices["p-night-guard"] == Decimal("39.99")
    assert prices["p-night-guard"] * 3 == Decimal("119.97")    # no float drift


def test_every_product_uses_a_shared_category_id():
    assert {p.category.category_id for p in products()} == SHARED_CATEGORY_IDS


def test_product_ids_are_unique():
    ids = [p.id for p in products()]
    assert len(ids) == len(set(ids))


def test_each_load_builds_new_product_objects():
    # Like a database read; the A2 D2 fix (compare ids, not objects) depends on this.
    repo = JsonProductRepository(DEFAULT_CATALOG)
    first = repo.load_catalog().find_product_by_id("p-pain-gel")
    second = repo.load_catalog().find_product_by_id("p-pain-gel")
    assert first is not second and first.id == second.id


def test_non_eligible_rows_exist_but_are_never_listed():
    catalog = JsonProductRepository(DEFAULT_CATALOG).load_catalog()
    assert catalog.find_product_by_id("p-whitening").is_fsa_eligible() is False
    assert "p-whitening" not in [p.id for p in catalog.filter_by_category("c-dental")]

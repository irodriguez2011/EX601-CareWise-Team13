"""A2 Part 2, Behavior A: add a product with a quantity to a budget.

Basis: R3, I1 (FSA eligible only), I2 (quantity >= 1), I3 (no duplicate product in a budget).
Expected values come from the test basis, written before running the code.
"""
from decimal import Decimal

import pytest

from .conftest import make_product


# T1 covers P1 / B2: eligible, new product, quantity 1 -> one purchase of quantity 1
def test_t1_new_eligible_product_quantity_1(budget):
    purchase = budget.add_planned_purchase(make_product("p-brush"), 1)
    assert purchase.quantity == 1
    assert budget.planned_purchases == (purchase,)


# T2 covers P1 / B3: quantity 2 -> one purchase of quantity 2
def test_t2_new_eligible_product_quantity_2(budget):
    purchase = budget.add_planned_purchase(make_product("p-brush"), 2)
    assert purchase.quantity == 2
    assert len(budget.planned_purchases) == 1


# T3 covers P4 / B1: quantity 0 on a new product -> ValueError, budget stays empty (I2)
def test_t3_new_product_quantity_0_rejected(budget):
    with pytest.raises(ValueError):
        budget.add_planned_purchase(make_product("p-brush"), 0)
    assert budget.planned_purchases == ()


# T4 covers P3: not FSA eligible -> ValueError, budget unchanged (I1)
def test_t4_ineligible_product_rejected(budget):
    with pytest.raises(ValueError):
        budget.add_planned_purchase(make_product("p-whiten"), 1)
    assert budget.planned_purchases == ()


# T5 covers P2 / B5: same product again with quantity 1 -> merged, quantity 3 -> 4 (I3)
def test_t5_same_product_merges_quantity(budget):
    product = make_product("p-brush")
    first = budget.add_planned_purchase(product, 3)
    second = budget.add_planned_purchase(product, 1)
    assert second is first
    assert first.quantity == 4
    assert len(budget.planned_purchases) == 1


# T6 covers P2 / B6: merge with quantity 2 -> 3 + 2 = 5
def test_t6_same_product_merge_quantity_2(budget):
    product = make_product("p-brush")
    budget.add_planned_purchase(product, 3)
    budget.add_planned_purchase(product, 2)
    assert budget.planned_purchases[0].quantity == 5


# T7 covers P5 / B4: quantity 0 on an existing product -> ValueError, quantity stays 3 (I2)
def test_t7_existing_product_quantity_0_rejected(budget):
    product = make_product("p-brush")
    budget.add_planned_purchase(product, 3)
    with pytest.raises(ValueError):
        budget.add_planned_purchase(product, 0)
    assert budget.planned_purchases[0].quantity == 3


# T8 covers P5 (below B4): quantity -1 on an existing product -> ValueError, quantity stays 3 (I2)
def test_t8_existing_product_negative_quantity_rejected(budget):
    product = make_product("p-brush")
    budget.add_planned_purchase(product, 3)
    with pytest.raises(ValueError):
        budget.add_planned_purchase(product, -1)
    assert budget.planned_purchases[0].quantity == 3


# T9 covers P6: same product id loaded twice through the controller -> one purchase, quantity 2 (I3)
def test_t9_same_product_id_via_controller_merges(planning):
    controller, budget, budgets = planning
    controller.add_product_to_budget("b-dental", "p-brush", 1)
    controller.add_product_to_budget("b-dental", "p-brush", 1)
    assert len(budget.planned_purchases) == 1
    assert budget.planned_purchases[0].quantity == 2
    assert budget.calculate_total_planned() == Decimal("99.98")
    assert budgets.save_count == 2


# T10 covers P3 through the controller: rejected add is never saved
def test_t10_controller_does_not_save_rejected_add(planning):
    controller, budget, budgets = planning
    with pytest.raises(ValueError):
        controller.add_product_to_budget("b-dental", "p-whiten", 1)
    assert budget.planned_purchases == ()
    assert budgets.save_count == 0

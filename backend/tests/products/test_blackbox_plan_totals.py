"""A2 Part 2, Behavior B: change or remove a planned purchase and keep the total planned correct.

Basis: R4, R5, I2 (quantity >= 1), I4 (total planned = sum of estimated costs).
Expected values come from the test basis, written before running the code.
"""
from decimal import Decimal

import pytest

from .conftest import make_product


# U1 covers Q4: empty budget -> total planned is exactly $0 (I4, empty sum)
def test_u1_empty_budget_total_is_zero(budget):
    assert budget.calculate_total_planned() == Decimal("0")


# U2 covers Q1 / C2: update to quantity 1 -> quantity 1, total = 1 x 49.99
def test_u2_update_quantity_to_1(budget):
    purchase = budget.add_planned_purchase(make_product("p-brush"), 2)
    purchase.update_quantity(1)
    assert purchase.quantity == 1
    assert budget.calculate_total_planned() == Decimal("49.99")


# U3 covers Q1 / C3: update to quantity 2 -> total = 2 x 49.99 = 99.98
def test_u3_update_quantity_to_2(budget):
    purchase = budget.add_planned_purchase(make_product("p-brush"), 1)
    purchase.update_quantity(2)
    assert purchase.quantity == 2
    assert budget.calculate_total_planned() == Decimal("99.98")


# U4 covers Q2 / C1: update to quantity 0 -> ValueError, quantity and total unchanged (I2, R5)
def test_u4_update_quantity_to_0_rejected(budget):
    purchase = budget.add_planned_purchase(make_product("p-brush"), 2)
    with pytest.raises(ValueError):
        purchase.update_quantity(0)
    assert purchase.quantity == 2
    assert budget.calculate_total_planned() == Decimal("99.98")


# U5 covers Q3: remove -> purchase gone, total drops by exactly its cost (R5, I4)
def test_u5_remove_purchase_updates_total(budget):
    brush = budget.add_planned_purchase(make_product("p-brush"), 1)
    floss = budget.add_planned_purchase(make_product("p-floss"), 1)
    budget.remove_planned_purchase(brush.id)
    assert budget.planned_purchases == (floss,)
    assert budget.calculate_total_planned() == Decimal("19.99")


# U6 covers Q1 money arithmetic: 3 x 19.99 + 1 x 12.50 = 72.47 exactly, no float drift (I4)
def test_u6_total_is_exact_decimal_sum(budget):
    budget.add_planned_purchase(make_product("p-floss"), 3)
    budget.add_planned_purchase(make_product("p-lens"), 1)
    assert budget.calculate_total_planned() == Decimal("72.47")


# U7-U9 cover C4-C6: totals just below / at / just above the $100.00 limit are all accepted and
# reported exactly. R4 only reports the total; no rule in the basis blocks planning past the limit
# (budget-exceeded alerts belong to the Category budgets slice).
@pytest.mark.parametrize("test_id, bandage_qty, expected", [
    ("U7", 0, Decimal("99.99")),    # 49.99 + 4 x 12.50              (just below)
    ("U8", 1, Decimal("100.00")),   # 49.99 + 4 x 12.50 + 1 x 0.01   (at)
    ("U9", 2, Decimal("100.01")),   # 49.99 + 4 x 12.50 + 2 x 0.01   (just above)
])
def test_u7_u9_total_around_spending_limit(budget, test_id, bandage_qty, expected):
    budget.add_planned_purchase(make_product("p-brush"), 1)
    budget.add_planned_purchase(make_product("p-lens"), 4)
    if bandage_qty:
        budget.add_planned_purchase(make_product("p-bandage"), bandage_qty)
    assert budget.calculate_total_planned() == expected
    assert len(budget.planned_purchases) == (3 if bandage_qty else 2)

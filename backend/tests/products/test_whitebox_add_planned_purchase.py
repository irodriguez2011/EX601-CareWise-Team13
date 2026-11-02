"""A2 Part 3: branch coverage of CategoryBudget.add_planned_purchase.

CFG (N = 9, E = 12, C(G) = 5; decision points D1-D4 + 1 = 5):
  N1 D1 not eligible?      N2 raise (ineligible)
  N3 D2 quantity < 1?      N4 raise (quantity)
  N5 D3 loop: next purchase?
  N6 D4 same product id?   N7 merge quantity, return existing
  N8 create, append, return new      N9 exit
Every test asserts the return value (or the exception) AND the resulting budget state.
"""
from decimal import Decimal

import pytest

from .conftest import make_product


# covers Path 1: N1 -> N2 -> N9  (D1 true)
def test_path1_ineligible_product_raises_and_budget_unchanged(budget):
    budget.add_planned_purchase(make_product("p-floss"), 1)
    with pytest.raises(ValueError, match="FSA-eligible"):
        budget.add_planned_purchase(make_product("p-whiten"), 1)
    assert [p.product.id for p in budget.planned_purchases] == ["p-floss"]
    assert budget.calculate_total_planned() == Decimal("19.99")


# covers Path 2: N1 -> N3 -> N4 -> N9  (D1 false, D2 true)
def test_path2_quantity_zero_raises_and_budget_unchanged(budget):
    budget.add_planned_purchase(make_product("p-brush"), 3)
    with pytest.raises(ValueError, match="at least 1"):
        budget.add_planned_purchase(make_product("p-brush"), 0)
    assert budget.planned_purchases[0].quantity == 3
    assert budget.calculate_total_planned() == Decimal("149.97")


# covers Path 3: N1 -> N3 -> N5 -> N8 -> N9  (D2 false, D3 false: empty budget)
def test_path3_empty_budget_creates_new_purchase(budget):
    product = make_product("p-brush")
    result = budget.add_planned_purchase(product, 1)
    assert result.product is product and result.quantity == 1
    assert budget.planned_purchases == (result,)
    assert budget.calculate_total_planned() == Decimal("49.99")


# covers Path 4: N1 -> N3 -> N5 -> N6 -> N7 -> N9  (D3 true, D4 true: same id, new instance)
def test_path4_same_product_id_merges_into_existing(budget):
    existing = budget.add_planned_purchase(make_product("p-brush"), 2)
    result = budget.add_planned_purchase(make_product("p-brush"), 1)
    assert result is existing
    assert result.quantity == 3
    assert budget.planned_purchases == (existing,)
    assert budget.calculate_total_planned() == Decimal("149.97")


# covers Path 5: N1 -> N3 -> N5 -> N6 -> N5 -> N8 -> N9  (D4 false, then D3 false)
def test_path5_different_product_appends_after_scanning(budget):
    floss = budget.add_planned_purchase(make_product("p-floss"), 2)
    result = budget.add_planned_purchase(make_product("p-brush"), 1)
    assert result is not floss and result.product.id == "p-brush" and result.quantity == 1
    assert budget.planned_purchases == (floss, result)
    assert floss.quantity == 2
    assert budget.calculate_total_planned() == Decimal("89.97")

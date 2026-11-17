"""ADR-0003 (Option B): "Left after plan" and how many of a product still fit.

Left after plan = Remaining (budget - spent from transactions) - Total planned.
It is derived, never stored, and never changes what "remaining" means elsewhere.
Expected values come from the Checkpoint 1 Screen 3 wireframe (Dental 2026:
budget $400.00, spent $300.00, plan $39.99 x 1 + $8.99 x 2) or from the boundary
rule "fits when price x quantity <= left after plan" (below / at / above).
"""
from datetime import date
from decimal import Decimal

import pytest

from carewise.domain.models import CategoryBudget
from carewise.products.domain import EligibleProduct
from carewise.products.planning import left_after_plan, max_quantity_that_fits

from .conftest import DENTAL


def product(product_id: str, price: str) -> EligibleProduct:
    return EligibleProduct(product_id, product_id, "dental item", Decimal(price), DENTAL, True)


NIGHT_GUARD = product("p-night-guard", "39.99")
PAIN_GEL = product("p-pain-gel", "8.99")
COLD_SORE = product("p-cold-sore", "17.99")


@pytest.fixture
def dental_400() -> CategoryBudget:
    return CategoryBudget("b-dental", "FSA001", DENTAL, Decimal("400.00"), Decimal("75"),
                          date(2026, 1, 1), date(2026, 12, 31))


@pytest.fixture
def wireframe_plan(dental_400) -> CategoryBudget:
    dental_400.add_planned_purchase(NIGHT_GUARD, 1)
    dental_400.add_planned_purchase(PAIN_GEL, 2)
    return dental_400


SPENT = Decimal("300.00")


# ---- left after plan --------------------------------------------------------

def test_wireframe_numbers(wireframe_plan):
    assert wireframe_plan.calculate_total_planned() == Decimal("57.97")
    assert left_after_plan(wireframe_plan, SPENT) == Decimal("42.03")


def test_empty_plan_leaves_the_whole_remaining(dental_400):
    assert left_after_plan(dental_400, SPENT) == Decimal("100.00")


def test_remaining_keeps_its_meaning_when_a_plan_exists(wireframe_plan):
    # Option D was rejected: planned purchases never change "remaining" (dashboard, alerts).
    assert wireframe_plan.calculate_remaining(SPENT) == Decimal("100.00")
    assert not wireframe_plan.is_exceeded(SPENT)


def test_already_exceeded_budget_goes_negative_without_raising(dental_400):
    # DASH-ADR-016: an exceeded budget shows $0 remaining, so Left after plan starts
    # from $0 and only the plan goes below it: 0.00 - 8.99 (was -58.99 before ADR-016).
    dental_400.add_planned_purchase(PAIN_GEL, 1)
    assert left_after_plan(dental_400, Decimal("450.00")) == Decimal("-8.99")


def test_plan_past_the_limit_is_reported_not_blocked(dental_400):
    # A2 U9 rule: planning above the limit is allowed; it only shows as negative.
    dental_400.add_planned_purchase(NIGHT_GUARD, 3)          # 119.97 on 100.00 remaining
    assert left_after_plan(dental_400, SPENT) == Decimal("-19.97")


# ---- how many still fit -------------------------------------------------------

def test_wireframe_cold_sore_fits_two_not_three(wireframe_plan):
    left = left_after_plan(wireframe_plan, SPENT)               # 42.03
    assert max_quantity_that_fits(COLD_SORE.get_price(), left) == 2   # 35.98 fits, 53.97 does not


@pytest.mark.parametrize("price, expected", [
    ("42.02", 1),   # one cent below what is left
    ("42.03", 1),   # exactly what is left: fits (<=)
    ("42.04", 0),   # one cent above
    ("14.01", 3),   # 3 x 14.01 = 42.03 exactly
])
def test_fit_boundary_below_at_above(price, expected):
    assert max_quantity_that_fits(Decimal(price), Decimal("42.03")) == expected


def test_product_already_planned_counts_only_the_added_quantity(wireframe_plan):
    # The gel already in the plan (2 x 8.99) is inside "planned"; adding more is tested
    # against what is left: 4 x 8.99 = 35.96 fits, 5 x 8.99 = 44.95 does not.
    left = left_after_plan(wireframe_plan, SPENT)
    assert max_quantity_that_fits(PAIN_GEL.get_price(), left) == 4


@pytest.mark.parametrize("left", ["0.00", "-58.99"])
def test_nothing_fits_when_nothing_is_left(left):
    assert max_quantity_that_fits(Decimal("0.01"), Decimal(left)) == 0


def test_free_product_has_no_limit():
    assert max_quantity_that_fits(Decimal("0.00"), Decimal("10.00")) is None

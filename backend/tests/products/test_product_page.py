"""MVP Products page (FR-11, FR-14, FR-15) through ProductPageController.

Uses in-memory fakes only. Ownership rule (ADR-0003, decided 2026-11-17): the same
check as the dashboard, account.is_managed_by(user_id), else PermissionError (403).
"""
from datetime import date
from decimal import Decimal

import pytest

from carewise.budget.repositories import InMemoryFSARepository
from carewise.domain.models import (
    AccountNotFoundError, CategoryBudget, FSAAccount, PlanYear, Transaction,
)
from carewise.domain.repositories import TransactionRepository
from carewise.domain.spending_service import SpendingService
from carewise.products.page import (
    BudgetNotFoundError, PlannedPurchaseNotFoundError, ProductPageController,
)
from carewise.products.repositories import (
    InMemoryPlannedPurchaseStore, InMemoryProductRepository,
)

from .conftest import CATALOG_ROWS, DENTAL, VISION

OWNER = "u00122344"
OTHER_USER = "u00456781"


class FakeTransactions(TransactionRepository):
    def __init__(self, transactions):
        self._transactions = transactions

    def find_for_period(self, account_id, start_date, end_date, category_id=None):
        return [t for t in self._transactions
                if t.account_id == account_id and start_date <= t.transaction_date <= end_date
                and (category_id is None or t.category_id == category_id)]


def make_account() -> FSAAccount:
    dental = CategoryBudget("b-dental", "FSA001", DENTAL, Decimal("100.00"), Decimal("75"),
                            date(2026, 1, 1), date(2026, 12, 31))
    vision = CategoryBudget("b-vision", "FSA001", VISION, Decimal("50.00"), Decimal("75"),
                            date(2026, 1, 1), date(2026, 12, 31))
    year = PlanYear("py-2026", 2026, Decimal("1000.00"), date(2026, 1, 1), date(2026, 12, 31),
                    budgets=[dental, vision])
    return FSAAccount("FSA001", "****4821", OWNER, "active", plan_years=[year])


@pytest.fixture
def plans():
    return InMemoryPlannedPurchaseStore()


@pytest.fixture
def page(plans):
    spent = [Transaction("t1", "FSA001", "c-dental", Decimal("30.00"), date(2026, 3, 1))]
    return ProductPageController(InMemoryFSARepository([make_account()]),
                                 InMemoryProductRepository(CATALOG_ROWS), plans,
                                 SpendingService(FakeTransactions(spent)))


# ---- FR-11: products for the budget's category ---------------------------------

def test_open_page_lists_only_eligible_products_of_the_budgets_category(page):
    data = page.open_page(OWNER, "FSA001", "b-dental")
    # p-whiten is dental but not FSA eligible; p-lens is eligible but vision.
    assert [p["product_id"] for p in data["products"]] == ["p-brush", "p-floss"]
    assert data["budget"]["category_name"] == "Dental"
    assert data["budget"]["year"] == 2026


def test_open_page_shows_budget_spent_remaining_planned_and_left(page):
    budget = page.open_page(OWNER, "FSA001", "b-dental")["budget"]
    assert (budget["amount"], budget["spent"], budget["remaining"],
            budget["planned"], budget["left_after_plan"]) == (
        "100.00", "30.00", "70.00", "0.00", "70.00")


def test_each_product_says_how_many_still_fit(page):
    products = {p["product_id"]: p for p in page.open_page(OWNER, "FSA001", "b-dental")["products"]}
    assert products["p-brush"]["max_quantity_that_fits"] == 1     # 49.99 of 70.00
    assert products["p-floss"]["max_quantity_that_fits"] == 3     # 3 x 19.99 = 59.97


# ---- FR-14 / FR-15: add, merge, totals ----------------------------------------

def test_add_returns_the_updated_plan_and_totals(page):
    data = page.add_product(OWNER, "FSA001", "b-dental", "p-floss", 2)
    assert data["planned_purchases"] == [{
        "purchase_id": data["planned_purchases"][0]["purchase_id"],
        "product_id": "p-floss", "name": "Water flosser", "price": "19.99",
        "quantity": 2, "estimated_cost": "39.98",
    }]
    assert data["budget"]["planned"] == "39.98"
    assert data["budget"]["left_after_plan"] == "30.02"
    assert data["message"] == "Added Water flosser × 2 to this budget."


def test_plan_is_kept_between_requests(page):
    page.add_product(OWNER, "FSA001", "b-dental", "p-floss", 1)
    assert page.open_page(OWNER, "FSA001", "b-dental")["budget"]["planned"] == "19.99"


def test_adding_again_merges_and_says_so(page):
    page.add_product(OWNER, "FSA001", "b-dental", "p-floss", 1)
    data = page.add_product(OWNER, "FSA001", "b-dental", "p-floss", 1)
    assert [(p["product_id"], p["quantity"]) for p in data["planned_purchases"]] == [("p-floss", 2)]
    assert data["message"] == ("Water flosser was already in this budget. "
                               "Quantity increased from 1 to 2.")


def test_plans_are_kept_per_budget(page):
    page.add_product(OWNER, "FSA001", "b-dental", "p-floss", 1)
    assert page.open_page(OWNER, "FSA001", "b-vision")["planned_purchases"] == []


def test_opening_the_page_twice_does_not_double_the_plan(page):
    # The in-memory account fake returns the same objects every time; the page must not
    # pile the stored plan onto them again on each load.
    page.add_product(OWNER, "FSA001", "b-dental", "p-floss", 1)
    page.open_page(OWNER, "FSA001", "b-dental")
    assert page.open_page(OWNER, "FSA001", "b-dental")["planned_purchases"][0]["quantity"] == 1


def test_planning_past_the_limit_is_allowed_and_shows_negative(page):
    data = page.add_product(OWNER, "FSA001", "b-dental", "p-brush", 2)   # 99.98 on 70.00
    assert data["budget"]["left_after_plan"] == "-29.98"
    assert all(p["max_quantity_that_fits"] == 0 for p in data["products"])


# ---- domain rules still apply through the page ----------------------------------

@pytest.mark.parametrize("product_id, quantity, message", [
    ("p-whiten", 1, "FSA-eligible"),      # I1
    ("p-floss", 0, "at least 1"),          # I2
    ("p-floss", -1, "at least 1"),         # I2, further below the boundary (A2 D1)
    ("p-nope", 1, "Unknown product"),
])
def test_rejected_add_saves_nothing(page, plans, product_id, quantity, message):
    with pytest.raises(ValueError, match=message):
        page.add_product(OWNER, "FSA001", "b-dental", product_id, quantity)
    assert plans.load("b-dental") == []


# ---- ownership check and not found ------------------------------------------------

def test_another_user_cannot_open_the_budget(page):
    with pytest.raises(PermissionError):
        page.open_page(OTHER_USER, "FSA001", "b-dental")


def test_another_user_cannot_add_to_the_plan(page, plans):
    with pytest.raises(PermissionError):
        page.add_product(OTHER_USER, "FSA001", "b-dental", "p-floss", 1)
    assert plans.load("b-dental") == []


def test_unknown_account(page):
    with pytest.raises(AccountNotFoundError):
        page.open_page(OWNER, "FSA999", "b-dental")


def test_unknown_budget(page):
    with pytest.raises(BudgetNotFoundError):
        page.open_page(OWNER, "FSA001", "b-nope")


# ---- budget picker: the budgets this user can plan for ----------------------------

def test_list_budgets_returns_the_users_current_budgets_sorted_by_category(page):
    budgets = page.list_budgets(OWNER, as_of=date(2026, 6, 1))
    assert [(b["budget_id"], b["category_name"]) for b in budgets] == [
        ("b-dental", "Dental"), ("b-vision", "Vision")]
    assert budgets[0] == {"account_id": "FSA001", "account_number": "****4821",
                          "budget_id": "b-dental", "category_id": "c-dental",
                          "category_name": "Dental", "year": 2026, "current": True}


def test_list_budgets_is_empty_for_another_user(page):
    # Only the user's own accounts are searched, so no other user's budget can appear.
    assert page.list_budgets(OTHER_USER, as_of=date(2026, 6, 1)) == []


def test_list_budgets_after_the_last_plan_year_lists_it_as_history(page):
    # No current year in 2030, but 2026 is still one of the 3 earlier years to look back on.
    budgets = page.list_budgets(OWNER, as_of=date(2030, 1, 1))
    assert [(b["budget_id"], b["year"], b["current"]) for b in budgets] == [
        ("b-dental", 2026, False), ("b-vision", 2026, False)]


def test_list_budgets_is_empty_before_any_plan_year(page):
    assert page.list_budgets(OWNER, as_of=date(2020, 1, 1)) == []


def test_list_budgets_adds_up_to_three_past_years_after_the_current_one(plans):
    def year(y):
        b = CategoryBudget(f"b-dental-{y}", "FSA001", DENTAL, Decimal("100.00"), Decimal("75"),
                           date(y, 1, 1), date(y, 12, 31))
        return PlanYear(f"py-{y}", y, Decimal("500.00"), date(y, 1, 1), date(y, 12, 31),
                        budgets=[b])
    account = FSAAccount("FSA001", "****4821", OWNER, "active",
                         plan_years=[year(y) for y in range(2022, 2027)])
    page = ProductPageController(InMemoryFSARepository([account]),
                                 InMemoryProductRepository(CATALOG_ROWS), plans,
                                 SpendingService(FakeTransactions([])))
    budgets = page.list_budgets(OWNER, as_of=date(2026, 6, 1))
    assert [(b["year"], b["current"]) for b in budgets] == [
        (2026, True), (2025, False), (2024, False), (2023, False)]


# ---- unhappy paths around the saved plan ----------------------------------------------

def test_rejected_add_leaves_an_existing_plan_unchanged(page, plans):
    page.add_product(OWNER, "FSA001", "b-dental", "p-floss", 2)
    with pytest.raises(ValueError):
        page.add_product(OWNER, "FSA001", "b-dental", "p-floss", -1)     # A2 D1 on the merge path
    assert plans.load("b-dental") == [("p-floss", 2)]


def test_a_planned_product_removed_from_the_catalog_drops_out_of_the_plan(plans):
    plans.save("b-dental", [("p-floss", 1), ("p-discontinued", 3)])
    spent = []
    page = ProductPageController(InMemoryFSARepository([make_account()]),
                                 InMemoryProductRepository(CATALOG_ROWS), plans,
                                 SpendingService(FakeTransactions(spent)))
    data = page.open_page(OWNER, "FSA001", "b-dental")
    assert [p["product_id"] for p in data["planned_purchases"]] == ["p-floss"]
    assert data["budget"]["planned"] == "19.99"


# ---- FR-16: change the quantity of a planned product, or remove it -------------------

def test_change_quantity_sets_the_plan_to_exactly_that_amount(page, plans):
    page.add_product(OWNER, "FSA001", "b-dental", "p-floss", 2)
    data = page.change_quantity(OWNER, "FSA001", "b-dental", "p-floss", 3)
    assert plans.load("b-dental") == [("p-floss", 3)]               # set to 3, not 2 + 3
    assert data["planned_purchases"][0]["quantity"] == 3
    assert data["budget"]["planned"] == "59.97"                     # 19.99 x 3
    assert data["budget"]["left_after_plan"] == "10.03"             # 100 - 30 spent - 59.97
    assert "message" not in data                                    # the new number is the feedback


def test_change_quantity_can_lower_it(page, plans):
    page.add_product(OWNER, "FSA001", "b-dental", "p-floss", 4)
    page.change_quantity(OWNER, "FSA001", "b-dental", "p-floss", 1)
    assert plans.load("b-dental") == [("p-floss", 1)]


@pytest.mark.parametrize("quantity", [0, -2])
def test_change_quantity_below_one_is_refused_and_saves_nothing(page, plans, quantity):
    page.add_product(OWNER, "FSA001", "b-dental", "p-floss", 2)
    with pytest.raises(ValueError, match="Remove the purchase instead"):
        page.change_quantity(OWNER, "FSA001", "b-dental", "p-floss", quantity)
    assert plans.load("b-dental") == [("p-floss", 2)]


def test_remove_takes_the_product_out_and_updates_the_totals(page, plans):
    page.add_product(OWNER, "FSA001", "b-dental", "p-floss", 2)
    page.add_product(OWNER, "FSA001", "b-dental", "p-brush", 1)
    data = page.remove_product(OWNER, "FSA001", "b-dental", "p-floss")
    assert plans.load("b-dental") == [("p-brush", 1)]
    assert [p["product_id"] for p in data["planned_purchases"]] == ["p-brush"]
    assert data["budget"]["planned"] == "49.99"
    assert data["message"] == "Removed Water flosser from this budget."


def test_a_removed_product_can_be_added_again_from_one(page, plans):
    page.add_product(OWNER, "FSA001", "b-dental", "p-floss", 5)
    page.remove_product(OWNER, "FSA001", "b-dental", "p-floss")
    page.add_product(OWNER, "FSA001", "b-dental", "p-floss", 1)
    assert plans.load("b-dental") == [("p-floss", 1)]


@pytest.mark.parametrize("action", ["change", "remove"])
def test_a_product_not_in_the_plan_is_not_found(page, action):
    with pytest.raises(PlannedPurchaseNotFoundError):
        if action == "change":
            page.change_quantity(OWNER, "FSA001", "b-dental", "p-floss", 2)
        else:
            page.remove_product(OWNER, "FSA001", "b-dental", "p-floss")


def test_another_user_cannot_change_or_remove(page, plans):
    page.add_product(OWNER, "FSA001", "b-dental", "p-floss", 2)
    with pytest.raises(PermissionError):
        page.change_quantity(OTHER_USER, "FSA001", "b-dental", "p-floss", 9)
    with pytest.raises(PermissionError):
        page.remove_product(OTHER_USER, "FSA001", "b-dental", "p-floss")
    assert plans.load("b-dental") == [("p-floss", 2)]

"""A2 Part 2 - black-box tests for Nathan's slice (set and monitor category budgets).

Every expected value comes from the test basis (R1-R5, I1-I4), written before running.
Test ids (T#) match the tables in bui_a2.pdf.
"""
from datetime import date
from decimal import Decimal as D

import pytest

from carewise.budget.domain import AlertType
from carewise.domain.models import CategoryBudget, Transaction
from .conftest import (ACCOUNT, DENTAL, OWNER, PLAN_END, PLAN_START,
                                   STRANGER, VISION)


# ---------------------------------------------------------------------------
# Behavior A: create / update a budget  (basis R1, R3, I1, I3)
# ---------------------------------------------------------------------------
def create(service, amount="400.00", threshold="75", user=OWNER,
           start=PLAN_START, end=PLAN_END):
    return service.create_budget(user, ACCOUNT, DENTAL, D(amount), D(threshold), start, end)


def test_T1_valid_budget_is_saved(service, budgets):                       # P-A1
    b = create(service)
    stored = budgets.find_by_id(b.budget_id)
    assert (stored.budget_amount, stored.alert_threshold) == (D("400.00"), D("75"))
    assert stored.category == DENTAL and budgets.save_calls == 1


@pytest.mark.parametrize("tid, amount, ok", [
    ("T2", "-0.01", False),   # B-A1 below
    ("T3", "0.00", False),    # B-A1 at   (amount must be > $0)
    ("T4", "0.01", True),     # B-A1 above
])
def test_amount_boundary(service, budgets, tid, amount, ok):               # P-A2 / B-A1
    if ok:
        b = create(service, amount=amount)
        assert budgets.find_by_id(b.budget_id).budget_amount == D(amount)
    else:
        with pytest.raises(ValueError):
            create(service, amount=amount)
        assert budgets.all() == [] and budgets.save_calls == 0


@pytest.mark.parametrize("tid, threshold, ok", [
    ("T5", "-0.01", False),   # B-A2 below lower bound
    ("T6", "0", False),       # B-A2 at lower bound (must be > 0%)
    ("T7", "0.01", True),     # B-A2 just above
    ("T8", "99.99", True),    # B-A3 just below upper bound
    ("T9", "100", True),      # B-A3 at upper bound (<= 100% allowed)
    ("T10", "100.01", False), # B-A3 just above
])
def test_threshold_boundary(service, budgets, tid, threshold, ok):         # P-A3 / B-A2, B-A3
    if ok:
        b = create(service, threshold=threshold)
        assert budgets.find_by_id(b.budget_id).alert_threshold == D(threshold)
    else:
        with pytest.raises(ValueError):
            create(service, threshold=threshold)
        assert budgets.all() == []


@pytest.mark.parametrize("tid, start, end, ok", [
    ("T11", date(2026, 3, 1), date(2026, 2, 28), False),  # B-A4 end one day before start
    ("T12", date(2026, 3, 1), date(2026, 3, 1), True),    # B-A4 end == start (one-day period)
    ("T13", date(2026, 3, 1), date(2026, 3, 2), True),    # B-A4 end one day after start
])
def test_period_boundary(service, budgets, tid, start, end, ok):           # P-A4 / B-A4
    if ok:
        b = create(service, start=start, end=end)
        assert budgets.find_by_id(b.budget_id).end_date == end
    else:
        with pytest.raises(ValueError):
            create(service, start=start, end=end)
        assert budgets.all() == []


def test_T14_unauthorized_create_saves_nothing(service, budgets):          # P-A5, I3
    with pytest.raises(PermissionError):
        create(service, user=STRANGER)
    assert budgets.all() == []


def test_T15_update_rejects_bad_threshold_and_leaves_budget_unchanged(service, budgets):  # P-A6, I1
    b = create(service)
    with pytest.raises(ValueError):
        service.update_budget(OWNER, b.budget_id, D("500.00"), D("0"))
    stored = budgets.find_by_id(b.budget_id)
    assert (stored.budget_amount, stored.alert_threshold) == (D("400.00"), D("75"))
    assert budgets.save_calls == 1   # only the original create


def test_T16_unauthorized_update_leaves_budget_unchanged(service, budgets):  # P-A5, I3
    b = create(service)
    with pytest.raises(PermissionError):
        service.update_budget(STRANGER, b.budget_id, D("500.00"), D("80"))
    assert budgets.find_by_id(b.budget_id).budget_amount == D("400.00")


def test_T17_update_unknown_budget_is_rejected(service, budgets):          # P-A7 invalid id
    with pytest.raises(LookupError):
        service.update_budget(OWNER, "no-such-budget", D("500.00"), D("80"))
    assert budgets.save_calls == 0


def test_T40_create_for_unknown_account_is_unauthorized(service, budgets):   # P-A5, I3
    # An account that does not exist has no manager, so no user may budget for it.
    # Branch coverage alone misses this: "account is None or ..." is one branch.
    with pytest.raises(PermissionError):
        service.create_budget(OWNER, "acct-missing", DENTAL, D("400.00"), D("75"),
                              PLAN_START, PLAN_END)
    assert budgets.all() == [] and budgets.save_calls == 0


def test_T41_rejected_update_leaves_active_alert_active(service, budgets, alerts):  # P-A6, I1, I4
    # I1: a rejected update changes nothing, and that includes the alert history.
    b = create(service)
    alert = service.evaluate_budget(b, D("350.00"))           # THRESHOLD_REACHED, active
    with pytest.raises(ValueError):
        service.update_budget(OWNER, b.budget_id, D("500.00"), D("0"))
    assert [a.alert_status for a in alerts.find_for_budget(b.budget_id)] == ["active"]
    assert alert.alert_status == "active"
    assert service.evaluate_budget(b, D("350.00")) is None    # still suppressed (I4)


# ---------------------------------------------------------------------------
# Behavior B: threshold alert and exceeded status  (basis R4, R5, I4)
# $400 budget at 75%  ->  threshold amount $300.00, budget amount $400.00
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("tid, spent, expected_type, exceeded", [
    ("T18", "0.00", None, False),                            # B-B0 at lower bound (nothing spent)
    ("T19", "0.01", None, False),                            # B-B0 just above lower bound
    ("T20", "299.99", None, False),                          # B-B1 below threshold
    ("T21", "300.00", AlertType.THRESHOLD_REACHED, False),   # B-B1 at threshold ("reaches")
    ("T22", "300.01", AlertType.THRESHOLD_REACHED, False),   # B-B1 above threshold
    ("T23", "399.99", AlertType.THRESHOLD_REACHED, False),   # B-B2 below budget
    ("T24", "400.00", AlertType.THRESHOLD_REACHED, False),   # B-B2 at budget: not exceeded
    ("T25", "400.01", AlertType.EXCEEDED, True),             # B-B2 above budget
])
def test_alert_boundaries(service, alerts, dental_400_at_75, tid, spent, expected_type, exceeded):
    alert = service.evaluate_budget(dental_400_at_75, D(spent))
    assert dental_400_at_75.is_exceeded(D(spent)) is exceeded
    # DASH-ADR-016: "left" is never negative; an exceeded budget shows $0 left (T25).
    assert dental_400_at_75.calculate_remaining(D(spent)) == max(D("400.00") - D(spent), D("0"))
    if expected_type is None:
        assert alert is None and alerts.all() == []
    else:
        assert alert.alert_type is expected_type
        assert alerts.all() == [alert]


def test_T26_negative_spent_is_rejected(service, alerts, dental_400_at_75):  # P-B4 invalid / B-B0 below
    with pytest.raises(ValueError):
        service.evaluate_budget(dental_400_at_75, D("-0.01"))
    assert alerts.all() == []


def test_T27_threshold_100_percent_alerts_at_budget_not_exceeded(service, alerts):  # B-B3
    b = CategoryBudget(None, ACCOUNT, DENTAL, D("400.00"), D("100"), PLAN_START, PLAN_END)
    alert = service.evaluate_budget(b, D("400.00"))
    assert alert.alert_type is AlertType.THRESHOLD_REACHED
    assert len(alerts.all()) == 1


def test_T28_repeated_evaluation_creates_one_alert(service, alerts, dental_400_at_75):  # I4
    first = service.evaluate_budget(dental_400_at_75, D("350.00"))   # dashboard load 1
    second = service.evaluate_budget(dental_400_at_75, D("350.00"))  # dashboard load 2
    assert first is not None and second is None
    assert len(alerts.find_for_budget("b-dental")) == 1


def test_T29_threshold_then_exceeded_gives_two_distinct_alerts(service, alerts, dental_400_at_75):
    service.evaluate_budget(dental_400_at_75, D("350.00"))
    service.evaluate_budget(dental_400_at_75, D("450.00"))
    types = [a.alert_type for a in alerts.find_for_budget("b-dental")]
    assert types == [AlertType.THRESHOLD_REACHED, AlertType.EXCEEDED]


def test_T30_new_crossing_after_budget_raised_alerts_again(service, budgets, alerts):  # R4 after R3 (state)
    b = service.create_budget(OWNER, ACCOUNT, DENTAL, D("400.00"), D("75"), PLAN_START, PLAN_END)
    assert service.evaluate_budget(b, D("350.00")).alert_type is AlertType.THRESHOLD_REACHED
    b = service.update_budget(OWNER, b.budget_id, D("1000.00"), D("75"))  # threshold now $750
    assert service.evaluate_budget(b, D("350.00")) is None                # back under threshold
    again = service.evaluate_budget(b, D("800.00"))                       # crosses the NEW threshold
    assert again is not None and again.alert_type is AlertType.THRESHOLD_REACHED
    assert len(alerts.find_for_budget(b.budget_id)) == 2


# ---------------------------------------------------------------------------
# Behavior C: which transactions count toward spent  (basis R2, I2)
# Budget period 2026-03-01 .. 2026-05-31 (inclusive)
# ---------------------------------------------------------------------------
@pytest.fixture
def spring_budget():
    return CategoryBudget(None, ACCOUNT, DENTAL, D("400.00"), D("75"),
                          date(2026, 3, 1), date(2026, 5, 31))


def tx(day, amount="10.00", account=ACCOUNT, category=DENTAL):
    return Transaction("t-test", account, category.category_id, D(amount), day)


@pytest.mark.parametrize("tid, txn, counts", [
    ("T31", tx(date(2026, 2, 28)), False),            # B-C1 day before start
    ("T32", tx(date(2026, 3, 1)), True),              # B-C1 on start
    ("T33", tx(date(2026, 3, 2)), True),              # B-C1 day after start
    ("T34", tx(date(2026, 5, 30)), True),             # B-C2 day before end
    ("T35", tx(date(2026, 5, 31)), True),             # B-C2 on end
    ("T36", tx(date(2026, 6, 1)), False),             # B-C2 day after end
    ("T37", tx(date(2026, 4, 15), account="acct-2"), False),   # P-C3 other account
    ("T38", tx(date(2026, 4, 15), category=VISION), False),    # P-C4 other category
])
def test_counts_toward(spring_budget, tid, txn, counts):
    assert spring_budget.counts_toward(txn) is counts


def test_T39_spent_sums_only_matching_transactions(spring_budget):          # R2, I2
    txns = [tx(date(2026, 2, 28), "100.00"), tx(date(2026, 3, 1), "25.10"),
            tx(date(2026, 5, 31), "74.90"), tx(date(2026, 6, 1), "100.00"),
            tx(date(2026, 4, 1), "50.00", category=VISION)]
    spent = spring_budget.calculate_amount_spent(txns)
    assert spent == D("100.00")
    assert spring_budget.calculate_remaining(spent) == D("300.00")
    assert not hasattr(spring_budget, "amount_spent")   # I2: spent is never stored


def test_T42_refund_reduces_budget_spent_never_below_zero(spring_budget):  # DASH-ADR-016, G2
    bought, refund = tx(date(2026, 4, 1), "100.00"), tx(date(2026, 4, 2), "-30.00")
    assert spring_budget.calculate_amount_spent([bought, refund]) == D("70.00")
    assert spring_budget.calculate_remaining(D("70.00")) == D("330.00")
    assert spring_budget.calculate_amount_spent([refund]) == D("0")      # refund alone


def test_T43_exceeded_budget_shows_zero_left_and_is_still_exceeded(spring_budget):  # ADR-016
    assert spring_budget.calculate_remaining(D("850.00")) == D("0")
    assert spring_budget.is_exceeded(D("850.00"))

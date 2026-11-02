"""A2 Part 3 - white-box branch coverage of BudgetService.evaluate_budget.

CFG: N = 11, E = 14, C(G) = 5 = 4 decision points + 1.  One test per basis path.
Each test asserts the return value AND the resulting state of the alert repository.
"""
from decimal import Decimal as D

import pytest

from carewise.budget.domain import AlertType, BudgetAlert
from .conftest import TODAY

BID = "b-dental"   # $400 budget, threshold 75% -> $300.00


def test_path1_negative_spent_raises(service, alerts, dental_400_at_75):
    # covers Path 1: N1 -> N2 -> N11   (D1 true)
    with pytest.raises(ValueError, match="cannot be negative"):
        service.evaluate_budget(dental_400_at_75, D("-5.00"))
    assert alerts.all() == []                                   # state: nothing written


def test_path2_exceeded_first_time_creates_exceeded_alert(service, alerts, dental_400_at_75):
    # covers Path 2: N1 -> N3 -> N4 -> N8 -> N10 -> N11   (D1 F, D2 T, D4 F)
    result = service.evaluate_budget(dental_400_at_75, D("450.00"))
    assert isinstance(result, BudgetAlert)
    assert (result.alert_type, result.amount_spent, result.alert_date) == \
           (AlertType.EXCEEDED, D("450.00"), TODAY)
    assert alerts.find_for_budget(BID) == [result]              # state: exactly one, saved
    assert result.alert_status == "active"


def test_path3_exceeded_already_alerted_returns_none(service, alerts, dental_400_at_75):
    # covers Path 3: N1 -> N3 -> N4 -> N8 -> N9 -> N11   (D1 F, D2 T, D4 T)
    earlier = BudgetAlert(BID, AlertType.EXCEEDED, TODAY, D("420.00"))
    alerts.save(earlier)
    result = service.evaluate_budget(dental_400_at_75, D("450.00"))
    assert result is None
    assert alerts.find_for_budget(BID) == [earlier]             # state: no duplicate added


def test_path4_threshold_first_time_creates_alert(service, alerts, dental_400_at_75):
    # covers Path 4: N1 -> N3 -> N5 -> N6 -> N8 -> N10 -> N11   (D1 F, D2 F, D3 T, D4 F)
    result = service.evaluate_budget(dental_400_at_75, D("300.00"))
    assert result.alert_type is AlertType.THRESHOLD_REACHED
    assert result.amount_spent == D("300.00")
    assert alerts.find_for_budget(BID) == [result]


def test_path5_below_threshold_returns_none(service, alerts, dental_400_at_75):
    # covers Path 5: N1 -> N3 -> N5 -> N7 -> N11   (D1 F, D2 F, D3 F)
    result = service.evaluate_budget(dental_400_at_75, D("299.99"))
    assert result is None
    assert alerts.all() == []                                   # state: nothing written

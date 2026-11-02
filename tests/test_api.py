"""The JSON the React dashboard receives (view model + FastAPI endpoints)."""
from datetime import date
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from carewise.domain.models import (
    BalanceType, CategoryBudget, DeadlineNotification, PlanYear, SpendingCategory,
)
from carewise.presentation.api import app
from carewise.presentation.dashboard_view import DashboardViewModel

client = TestClient(app)
AS_OF = "2026-10-16"


def get(user, account, **extra):
    return client.get("/api/dashboard", params={"user_id": user, "account_id": account, **extra})


# --- view model (no HTTP) ---------------------------------------------------

def test_view_model_starts_empty():
    assert DashboardViewModel().to_dict() == {
        "plan_year": None, "balance": None, "balance_type": None,
        "deadline_notice": None, "budgets": [], "history": []}


def test_view_model_turns_domain_objects_into_plain_data():
    view = DashboardViewModel()
    plan_year = PlanYear("p", 2026, Decimal("2000"), date(2026, 1, 1), date(2026, 12, 31))
    notice = DeadlineNotification()
    notice.evaluate(plan_year, Decimal("1171"), date(2026, 10, 16))
    budget = CategoryBudget("b", "a", SpendingCategory("c", "Dental"), Decimal("400"),
                            Decimal("75"), date(2026, 1, 1), date(2026, 12, 31))

    view.show_notification(notice)
    view.show_balance(plan_year, Decimal("829"), BalanceType.TOTAL)
    view.show_budgets([budget], {"b": Decimal("300")})
    view.show_history([plan_year], {"p": Decimal("2500")})   # overspent history year

    data = view.to_dict()
    assert data["deadline_notice"] == "$1,171 expires in 76 days. Deadline Dec 31, 2026."
    assert data["balance"] == {"total": 2000.0, "spent": 829.0, "remaining": 1171.0}
    assert data["balance_type"] == "total"
    assert data["budgets"][0] == {
        "budget_id": "b", "category": "Dental", "amount": 400.0, "spent": 300.0,
        "remaining": 100.0, "alert_threshold": 75.0, "threshold_reached": True,
        "exceeded": False}
    assert data["history"] == [{"year": 2026, "total": 2000.0, "spent": 2500.0, "remaining": 0.0}]


def test_view_model_shows_no_notice_when_none_applies():
    view = DashboardViewModel()
    view.show_notification(None)
    assert view.to_dict()["deadline_notice"] is None


# --- endpoints, on the committed data/*.json --------------------------------

def test_api_dashboard_for_maria_matches_the_wireframe():
    r = get("u00122344", "FSA001", as_of=AS_OF)

    assert r.status_code == 200
    body = r.json()
    assert body["account"] == {"account_id": "FSA001", "account_number": "****4821"}
    assert body["plan_year"] == 2026
    assert body["balance"] == {"total": 2000.0, "spent": 829.0, "remaining": 1171.0}
    assert body["deadline_notice"] == "$1,171 expires in 76 days. Deadline Dec 31, 2026."
    assert [h["year"] for h in body["history"]] == [2025, 2024, 2023]
    dental = next(b for b in body["budgets"] if b["category"] == "Dental")
    assert dental["spent"] == 300.0 and dental["threshold_reached"] is True


def test_api_grace_period_notice():
    body = get("u00122344", "FSA002", as_of="2027-01-15").json()

    assert body["deadline_notice"] == "$1,500 expires in 75 days. Deadline Mar 31, 2027."


def test_api_no_notice_when_nothing_is_left():
    assert get("u98765252", "FSA003", as_of=AS_OF).json()["deadline_notice"] is None


def test_api_selecting_a_past_year_and_a_balance_type():
    body = get("u00122344", "FSA001", year=2025, balance_type="spent", as_of=AS_OF).json()

    assert body["plan_year"] == 2025
    assert body["balance"]["spent"] == 1840.0
    assert body["balance_type"] == "spent"


def test_api_account_with_no_current_plan_year_still_answers():
    body = get("u00456781", "FSA006", as_of=AS_OF).json()

    assert body["balance"] is None and body["plan_year"] is None
    assert [h["year"] for h in body["history"]] == [2022]


@pytest.mark.parametrize("user, account, status", [
    ("u98765252", "FSA001", 403),      # someone else's account
    ("u00789120", "FSA001", 403),         # user without accounts
    ("nobody", "FSA001", 403),
    ("u00122344", "FSA999", 404),       # unknown account
])
def test_api_rejects_unauthorized_and_unknown(user, account, status):
    assert get(user, account, as_of=AS_OF).status_code == status


def test_api_unknown_year_is_404():
    assert get("u00122344", "FSA001", year=1999, as_of=AS_OF).status_code == 404


@pytest.mark.parametrize("params", [{"balance_type": "bogus"}, {"as_of": "not-a-date"},
                                    {"year": "abc"}])
def test_api_rejects_malformed_parameters(params):
    assert get("u00122344", "FSA001", **params).status_code == 422


def test_api_requires_user_and_account():
    assert client.get("/api/dashboard").status_code == 422


@pytest.mark.parametrize("user, expected", [
    ("u00122344", ["FSA001", "FSA002"]), ("u98765252", ["FSA003", "FSA004"]),
    ("u00456781", ["FSA005", "FSA006"]), ("u00789120", []), ("nobody", [])])
def test_api_lists_the_accounts_a_user_can_select(user, expected):
    r = client.get("/api/accounts", params={"user_id": user})

    assert r.status_code == 200
    assert [a["account_id"] for a in r.json()] == expected


def test_api_account_list_includes_number_and_status():
    accounts = client.get("/api/accounts", params={"user_id": "u00456781"}).json()

    assert accounts[1] == {"account_id": "FSA006", "account_number": "****5504",
                           "account_status": "closed"}

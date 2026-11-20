"""/api/dashboard sends the plan year's transactions (date, amount, category) for the
spending chart.

Read-only GETs on the committed data/accounts.json and data/transactions.json.
"""
from fastapi.testclient import TestClient

from carewise.presentation import api


def dashboard(user_id, account_id, as_of, year=None):
    params = {"user_id": user_id, "account_id": account_id, "as_of": as_of}
    if year:
        params["year"] = year
    return TestClient(api.app).get("/api/dashboard", params=params).json()


def test_maria_gets_her_2026_transactions_oldest_first_with_category_names():
    rows = dashboard("u00122344", "FSA001", "2026-10-16")["transactions"]
    assert rows[0] == {"date": "2026-01-01", "amount": 100.0, "category": "Dental"}
    assert [r["date"] for r in rows] == sorted(r["date"] for r in rows)
    assert {"Dental", "Vision", "Prescriptions", "Medical devices", "Mental health",
            "First aid", "Other"} <= {r["category"] for r in rows}


def test_transactions_add_up_to_the_spent_balance():
    data = dashboard("u00122344", "FSA001", "2026-10-16")
    assert round(sum(r["amount"] for r in data["transactions"]), 2) == data["balance"]["spent"]


def test_nothing_after_as_of_is_sent():
    rows = dashboard("u00122344", "FSA001", "2026-03-04")["transactions"]
    assert rows and all(r["date"] <= "2026-03-04" for r in rows)


def test_a_past_year_sends_that_years_transactions():
    rows = dashboard("u00122344", "FSA001", "2026-10-16", year=2025)["transactions"]
    assert all(r["date"].startswith("2025") for r in rows)



def test_the_shown_plan_year_comes_with_its_dates():
    assert dashboard("u00122344", "FSA001", "2026-10-16")["plan_dates"] == {
        "start": "2026-01-01", "end": "2026-12-31"}
    assert dashboard("u00122344", "FSA001", "2026-10-16", year=2025)["plan_dates"]["end"] == "2025-12-31"

"""Budget setup API: GET /api/budget-setup, POST /api/budgets, PUT /api/budgets/{id}.

Runs on a copy of data/accounts.json in tmp_path (the committed file is never written)
and logs to tmp_path, like the dashboard API tests.
"""
import json
import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from carewise.budget.repositories import InMemoryAlertRepository
from carewise.data.json_repositories import JsonBudgetRepository, JsonFSARepository
from carewise.presentation import api

DATA = Path(__file__).resolve().parents[3] / "data" / "accounts.json"
MARIA, LINDA = "u00122344", "u00456781"      # FSA001 belongs to Maria, FSA005 to Linda
AS_OF = "2026-10-16"


@pytest.fixture
def path(tmp_path, monkeypatch):
    copy = tmp_path / "accounts.json"
    shutil.copy(DATA, copy)
    fsa = JsonFSARepository(copy)
    monkeypatch.setattr(api, "accounts", fsa)
    monkeypatch.setattr(api, "budgets", JsonBudgetRepository(fsa, copy))
    monkeypatch.setattr(api, "alerts", InMemoryAlertRepository())
    api.configure_logging(tmp_path)
    yield copy
    api.configure_logging(tmp_path)


@pytest.fixture
def client(path):
    return TestClient(api.app, raise_server_exceptions=False)


def new_budget(**changes):
    body = {"user_id": MARIA, "account_id": "FSA001", "year": 2026,
            "category_id": "c-vision", "budget_amount": "150.00", "alert_threshold": "80"}
    body.update(changes)
    return body


def post(client, **changes):
    return client.post("/api/budgets", params={"as_of": AS_OF}, json=new_budget(**changes))


# --- GET /api/budget-setup -------------------------------------------------

def test_setup_options_for_the_dashboard_link(client):
    reply = client.get("/api/budget-setup", params={"user_id": MARIA, "account_id": "FSA001",
                                                    "year": 2026, "as_of": AS_OF})
    assert reply.status_code == 200
    data = reply.json()
    assert data["plan_year"] == {"plan_year_id": "FSA001-2026", "year": 2026,
                                 "start_date": "2026-01-01", "end_date": "2026-12-31",
                                 "editable": True}
    assert data["plan_years"] == [2026, 2025, 2024, 2023]
    assert len(data["categories"]) == 7
    dental = next(b for b in data["budgets"] if b["budget_id"] == "b-fsa001-dental")
    assert (dental["amount"], dental["alert_threshold"], dental["threshold_amount"]) == (400, 75, 300)
    assert dental["remaining"] == dental["amount"] - dental["spent"]          # R2


def test_setup_without_year_opens_the_current_plan_year(client):
    reply = client.get("/api/budget-setup", params={"user_id": MARIA, "account_id": "FSA001",
                                                    "as_of": AS_OF})
    assert reply.json()["plan_year"]["year"] == 2026


@pytest.mark.parametrize("user, account, year, status", [
    (LINDA, "FSA001", 2026, 403),        # not the owner (I3)
    (MARIA, "FSA999", 2026, 403),         # unknown account: same answer as T40
    (MARIA, "FSA001", 2019, 404),         # no such plan year
])
def test_setup_rejections(client, user, account, year, status):
    reply = client.get("/api/budget-setup", params={"user_id": user, "account_id": account,
                                                    "year": year})
    assert reply.status_code == status


# --- POST /api/budgets -----------------------------------------------------

def test_create_saves_and_the_dashboard_shows_it(client, path):
    reply = post(client)
    assert reply.status_code == 201
    made = reply.json()
    assert (made["category"], made["amount"], made["alert_threshold"]) == ("Vision", 150, 80)
    assert (made["start_date"], made["end_date"]) == ("2026-01-01", "2026-12-31")  # plan-year default
    saved_ids = [r["budgetId"] for r in json.loads(path.read_text())["accounts"][0]
                 ["depositAccount"]["carewise"]["planYears"][-1]["budgets"]]
    assert made["budget_id"] in saved_ids
    dash = client.get("/api/dashboard", params={"user_id": MARIA, "account_id": "FSA001",
                                                "year": 2026, "as_of": AS_OF}).json()
    assert made["budget_id"] in [b["budget_id"] for b in dash["budgets"]]   # cross-slice


@pytest.mark.parametrize("changes, status", [
    ({"budget_amount": "0.00"}, 422),                                  # R1 / I1
    ({"alert_threshold": "100.01"}, 422),                              # R3 / I1
    ({"alert_threshold": "0"}, 422),
    ({"category_id": "c-unknown"}, 422),
    ({"start_date": "2025-12-01", "end_date": "2026-03-31"}, 422),     # outside plan year
    ({"start_date": "2026-03-01", "end_date": "2026-02-28"}, 422),     # end before start
    ({"budget_amount": "10.001"}, 422),                                # more than cents
    ({"user_id": LINDA}, 403),                                        # I3
    ({"year": 2019}, 404),
])
def test_create_rejections_save_nothing(client, path, changes, status):
    original = path.read_text()
    assert post(client, **changes).status_code == status
    assert path.read_text() == original


# --- PUT /api/budgets/{id} -------------------------------------------------

def put(client, budget_id="b-fsa001-dental", user=MARIA, amount="500.00", threshold="80"):
    return client.put(f"/api/budgets/{budget_id}", params={"as_of": AS_OF}, json={
        "user_id": user, "budget_amount": amount, "alert_threshold": threshold})


def test_update_changes_amount_and_threshold(client, path):
    reply = put(client)
    assert reply.status_code == 200
    assert (reply.json()["amount"], reply.json()["alert_threshold"]) == (500, 80)
    assert '"budgetAmount": "500.00"' in path.read_text()


def test_update_from_the_dashboard_edit_link_shows_on_the_dashboard(client, path):
    """Dashboard "Edit" link -> Budget setup PUT -> dashboard (cross-slice, FR-05/FR-07):
    the dashboard reads the saved amount and threshold and recomputes its read-only flags."""
    def dental():
        dash = client.get("/api/dashboard", params={"user_id": MARIA, "account_id": "FSA001",
                                                    "year": 2026, "as_of": AS_OF})
        assert dash.status_code == 200
        return next(b for b in dash.json()["budgets"] if b["budget_id"] == "b-fsa001-dental")

    before = dental()
    assert (before["amount"], before["alert_threshold"]) == (400, 75)
    assert put(client, amount="900.00", threshold="90").status_code == 200
    after = dental()
    spent = after["spent"]
    assert spent == before["spent"]                       # spending is never edited (Rule 4)
    assert (after["amount"], after["alert_threshold"]) == (900, 90)
    assert after["remaining"] == 900 - spent
    assert after["threshold_reached"] == (spent >= 810)    # 90% of $900
    assert after["exceeded"] is False


@pytest.mark.parametrize("kwargs, status", [
    ({"threshold": "0"}, 422),                    # R3: rejected, unchanged (I1)
    ({"amount": "-1.00"}, 422),
    ({"user": LINDA}, 403),                      # I3
    ({"budget_id": "no-such-budget"}, 404),
])
def test_update_rejections_change_nothing(client, path, kwargs, status):
    original = path.read_text()
    assert put(client, **kwargs).status_code == status
    assert path.read_text() == original


# --- wiring ----------------------------------------------------------------

def test_writes_answer_501_without_the_json_backend(client, monkeypatch):
    monkeypatch.setattr(api, "budgets", None)
    assert post(client).status_code == 501
    assert put(client).status_code == 501


def test_cors_lets_the_react_dev_server_post(client):
    reply = client.options("/api/budgets", headers={
        "Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST"})
    assert reply.status_code == 200
    assert "POST" in reply.headers["access-control-allow-methods"]


def test_errors_are_logged(client, path):
    put(client, user=LINDA)
    for handler in api.logger.handlers:
        handler.flush()
    log = (path.parent / "api.log").read_text()
    assert f"PUT /api/budgets/b-fsa001-dental?as_of={AS_OF} -> 403" in log

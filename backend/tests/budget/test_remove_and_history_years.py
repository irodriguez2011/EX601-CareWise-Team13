"""Removing a budget, and history years being read-only (team review, Nov 2026).

API tests run on a copy of data/accounts.json in tmp_path (the committed file is never
written). Service tests use the in-memory fakes from conftest.py.
"""
import json
import shutil
from datetime import date
from decimal import Decimal as D
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from carewise.budget.repositories import (InMemoryAlertRepository, InMemoryBudgetRepository,
                                          InMemoryFSARepository)
from carewise.budget.services import BudgetService
from carewise.data.json_repositories import JsonBudgetRepository, JsonFSARepository
from carewise.domain.models import FSAAccount, PlanYear, PlanYearClosedError, SpendingCategory
from carewise.presentation import api

DATA = Path(__file__).resolve().parents[3] / "data" / "accounts.json"
MARIA, LINDA = "u00122344", "u00456781"
AS_OF = "2026-10-16"
DENTAL = SpendingCategory("c-dental", "Dental")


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


def setup_page(client, year=None, as_of=AS_OF):
    params = {"user_id": MARIA, "account_id": "FSA001", "as_of": as_of}
    if year:
        params["year"] = year
    return client.get("/api/budget-setup", params=params).json()


def history_budget_id(client):
    """Any budget in Maria's 2025 plan year (it ended on Dec 31, 2025)."""
    return setup_page(client, 2025)["budgets"][0]["budget_id"]


def _walk_budgets(node):
    if isinstance(node, dict):
        if "budget_id" in node and "budget_amount" in node:
            yield node
        for v in node.values():
            yield from _walk_budgets(v)
    elif isinstance(node, list):
        for v in node:
            yield from _walk_budgets(v)


# --- remove a budget -----------------------------------------------------------

def test_remove_deletes_the_budget_and_saves_the_file(client, path):
    reply = client.delete("/api/budgets/b-fsa001-dental", params={"user_id": MARIA, "as_of": AS_OF})
    assert reply.status_code == 200
    assert reply.json() == {"budget_id": "b-fsa001-dental", "category": "Dental"}
    assert "b-fsa001-dental" not in {b["budget_id"] for b in setup_page(client)["budgets"]}
    assert "b-fsa001-dental" not in {b["budget_id"] for b in _walk_budgets(json.loads(path.read_text()))}


def test_removed_budget_spending_shows_as_not_budgeted_on_the_dashboard(client):
    client.delete("/api/budgets/b-fsa001-dental", params={"user_id": MARIA, "as_of": AS_OF})
    dash = client.get("/api/dashboard", params={"user_id": MARIA, "account_id": "FSA001",
                                                "as_of": AS_OF}).json()
    assert "Dental" not in {b["category"] for b in dash["budgets"]}
    assert dash["balance"]["spent"] == 829.0      # the spending itself is untouched


def test_a_removed_category_can_be_budgeted_again(client):
    client.delete("/api/budgets/b-fsa001-dental", params={"user_id": MARIA, "as_of": AS_OF})
    reply = client.post("/api/budgets", params={"as_of": AS_OF}, json={
        "user_id": MARIA, "account_id": "FSA001", "year": 2026, "category_id": "c-dental",
        "budget_amount": "450.00", "alert_threshold": "80"})
    assert reply.status_code == 201


def test_remove_someone_elses_budget_is_403_and_keeps_it(client):
    reply = client.delete("/api/budgets/b-fsa001-dental", params={"user_id": LINDA, "as_of": AS_OF})
    assert reply.status_code == 403
    assert "b-fsa001-dental" in {b["budget_id"] for b in setup_page(client)["budgets"]}


def test_remove_unknown_budget_is_404(client):
    assert client.delete("/api/budgets/nope", params={"user_id": MARIA}).status_code == 404


def test_cors_allows_delete(client):
    reply = client.options("/api/budgets/b-fsa001-dental", headers={
        "Origin": "http://localhost:5173", "Access-Control-Request-Method": "DELETE"})
    assert "DELETE" in reply.headers["access-control-allow-methods"]


# --- history years are read-only ---------------------------------------------------

def test_setup_page_marks_current_year_editable_and_history_years_not(client):
    assert setup_page(client)["plan_year"]["editable"] is True
    assert setup_page(client, 2025)["plan_year"]["editable"] is False


def test_editing_a_history_year_budget_is_refused(client):
    budget_id = history_budget_id(client)
    reply = client.put(f"/api/budgets/{budget_id}", params={"as_of": AS_OF}, json={
        "user_id": MARIA, "budget_amount": "999.00", "alert_threshold": "80"})
    assert reply.status_code == 422
    assert reply.json()["detail"] == (
        "History year budgets can't be edited. The 2025 plan year ended on Dec 31, 2025.")
    amounts = {b["budget_id"]: b["amount"] for b in setup_page(client, 2025)["budgets"]}
    assert amounts[budget_id] != 999.0


def test_removing_a_history_year_budget_is_refused(client):
    budget_id = history_budget_id(client)
    reply = client.delete(f"/api/budgets/{budget_id}", params={"user_id": MARIA, "as_of": AS_OF})
    assert reply.status_code == 422
    assert budget_id in {b["budget_id"] for b in setup_page(client, 2025)["budgets"]}


def test_creating_a_budget_in_a_history_year_is_refused(client):
    before = {b["budget_id"] for b in setup_page(client, 2025)["budgets"]}
    reply = client.post("/api/budgets", params={"as_of": AS_OF}, json={
        "user_id": MARIA, "account_id": "FSA001", "year": 2025, "category_id": "c-other",
        "budget_amount": "100.00", "alert_threshold": "75"})
    assert reply.status_code == 422
    assert reply.json()["detail"] == (
        "History year budgets can't be created. The 2025 plan year ended on Dec 31, 2025.")
    assert {b["budget_id"] for b in setup_page(client, 2025)["budgets"]} == before


def test_creating_in_the_current_year_still_works(client):
    reply = client.post("/api/budgets", params={"as_of": AS_OF}, json={
        "user_id": MARIA, "account_id": "FSA001", "year": 2026, "category_id": "c-other",
        "budget_amount": "100.00", "alert_threshold": "75"})
    assert reply.status_code == 201


def test_last_day_of_the_plan_year_is_still_editable(client):
    reply = client.put("/api/budgets/b-fsa001-dental", params={"as_of": "2026-12-31"}, json={
        "user_id": MARIA, "budget_amount": "450.00", "alert_threshold": "80"})
    assert reply.status_code == 200
    reply = client.put("/api/budgets/b-fsa001-dental", params={"as_of": "2027-01-01"}, json={
        "user_id": MARIA, "budget_amount": "460.00", "alert_threshold": "80"})
    assert reply.status_code == 422


# --- service level ---------------------------------------------------------------

def _service(today):
    account = FSAAccount("acct-1", "****0001", "u-owner", "active")
    account.plan_years.append(PlanYear("py-2025", 2025, D("1000"), date(2025, 1, 1), date(2025, 12, 31)))
    budgets, alerts = InMemoryBudgetRepository(), InMemoryAlertRepository()
    service = BudgetService(InMemoryFSARepository([account]), budgets, alerts, today=lambda: today)
    budget = service.create_budget("u-owner", "acct-1", DENTAL, D("400"), D("75"),
                                   date(2025, 1, 1), date(2025, 12, 31))
    return service, budgets, budget


def test_service_delete_removes_it_while_the_year_is_open():
    service, budgets, budget = _service(date(2025, 6, 1))
    service.delete_budget("u-owner", budget.budget_id)
    assert budgets.find_by_id(budget.budget_id) is None


def test_service_refuses_changes_once_the_year_has_ended():
    service, budgets, budget = _service(date(2026, 1, 1))
    with pytest.raises(PlanYearClosedError):
        service.update_budget("u-owner", budget.budget_id, D("500"), D("80"))
    with pytest.raises(PlanYearClosedError):
        service.delete_budget("u-owner", budget.budget_id)
    assert budgets.find_by_id(budget.budget_id) is not None


def test_service_delete_checks_the_owner_first():
    service, budgets, budget = _service(date(2025, 6, 1))
    with pytest.raises(PermissionError):
        service.delete_budget("u-stranger", budget.budget_id)
    assert budgets.find_by_id(budget.budget_id) is not None

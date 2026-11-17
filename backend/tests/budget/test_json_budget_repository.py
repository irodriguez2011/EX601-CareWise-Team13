"""JsonBudgetRepository: budgets saved into accounts.json (budget setup page).

Every test works on a copy of the committed data/accounts.json in tmp_path, so the
real file is never changed.
"""
import json
import shutil
from datetime import date
from decimal import Decimal as D
from pathlib import Path

import pytest

from carewise.data import json_export
from carewise.data.json_repositories import JsonBudgetRepository, JsonFSARepository
from carewise.domain.models import CategoryBudget, SpendingCategory

DATA = Path(__file__).resolve().parents[3] / "data" / "accounts.json"
VISION = SpendingCategory("c-vision", "Vision")


@pytest.fixture
def path(tmp_path):
    copy = tmp_path / "accounts.json"
    shutil.copy(DATA, copy)
    return copy


@pytest.fixture
def fsa(path):
    return JsonFSARepository(path)


@pytest.fixture
def repo(fsa, path):
    return JsonBudgetRepository(fsa, path)


def vision_2026(amount="150.00", start=date(2026, 1, 1), end=date(2026, 12, 31)):
    return CategoryBudget(None, "FSA001", VISION, D(amount), D("80"), start, end)


def rows_2026(path, account="FSA001"):
    doc = json.loads(path.read_text())
    acct = next(a["depositAccount"] for a in doc["accounts"]
                if a["depositAccount"]["accountId"] == account)
    year = next(p for p in acct["carewise"]["planYears"] if p["year"] == 2026)
    return year["budgets"]


def test_find_by_id_reads_a_seed_budget(repo):
    b = repo.find_by_id("b-fsa001-dental")
    assert (b.account_id, b.category.category_id, b.budget_amount, b.alert_threshold) == \
        ("FSA001", "c-dental", D("400.00"), D("75.00"))


def test_find_by_id_unknown_is_none(repo):
    assert repo.find_by_id("no-such-budget") is None


def test_unchanged_save_rewrites_the_file_identically(repo, path):
    repo.save(repo.find_by_id("b-fsa001-dental"))
    assert json.loads(path.read_text()) == json.loads(DATA.read_text())


def test_new_budget_goes_into_the_plan_year_that_holds_its_period(repo, path):
    saved = repo.save(vision_2026())
    row = rows_2026(path)[-1]
    assert row == {"budgetId": saved.budget_id, "categoryId": "c-vision", "categoryName": "Vision",
                   "budgetAmount": "150.00", "alertThreshold": "80.00",
                   "startDate": "2026-01-01", "endDate": "2026-12-31"}   # money stays text


def test_saved_budget_survives_a_restart(repo, path):
    saved = repo.save(vision_2026())
    fresh = JsonBudgetRepository(JsonFSARepository(path), path)       # new process
    assert fresh.find_by_id(saved.budget_id).budget_amount == D("150.00")


def test_dashboard_sees_a_new_budget_without_restart(repo, fsa):
    saved = repo.save(vision_2026())
    year = next(p for p in fsa.find_account("FSA001").plan_years if p.year == 2026)
    assert saved.budget_id in [b.budget_id for b in year.budgets]


def test_update_replaces_the_row_and_adds_no_duplicate(repo, path):
    before = len(rows_2026(path))
    b = repo.find_by_id("b-fsa001-dental")
    b.update_budget(D("500.00"), D("80"))
    repo.save(b)
    rows = rows_2026(path)
    assert len(rows) == before
    dental = next(r for r in rows if r["budgetId"] == "b-fsa001-dental")
    assert (dental["budgetAmount"], dental["alertThreshold"]) == ("500.00", "80.00")


def test_period_outside_every_plan_year_saves_nothing(repo, path):
    original = path.read_text()
    with pytest.raises(ValueError, match="inside one plan year"):
        repo.save(vision_2026(start=date(2026, 12, 1), end=date(2027, 1, 31)))
    assert path.read_text() == original


def test_crash_during_write_keeps_the_previous_file(repo, path, monkeypatch):
    # Recovery: the rename never happens, so the old file must be intact and no temp left.
    original = path.read_text()

    def crash(*args):
        raise OSError("disk full")
    monkeypatch.setattr(json_export.os, "replace", crash)
    with pytest.raises(OSError):
        repo.save(vision_2026())
    assert path.read_text() == original
    assert list(path.parent.glob("*.tmp")) == []


def test_new_budget_after_a_restart_does_not_overwrite_a_saved_one(repo, path):
    # Defect found while wiring the page: ids came from a counter that restarts at 1
    # with the server, so the first budget after a restart reused "budget-1" and
    # replaced the saved one. Ids are now random.
    first = repo.save(vision_2026())
    after_restart = JsonBudgetRepository(JsonFSARepository(path), path)
    second = after_restart.save(CategoryBudget(None, "FSA001", SpendingCategory("c-rx", "Prescriptions"),
                                               D("90.00"), D("75"), date(2026, 1, 1), date(2026, 12, 31)))
    assert first.budget_id != second.budget_id
    reread = JsonBudgetRepository(JsonFSARepository(path), path)
    assert reread.find_by_id(first.budget_id).category.category_id == "c-vision"
    assert reread.find_by_id(second.budget_id).category.category_id == "c-rx"

"""HTTP layer of the MVP Products page, on the committed JSON mock data (data/*.json).

Each test builds its own app with a fresh plan store, so tests never share a plan.
One test checks the real app (presentation/api.py) mounts the router.
"""
from datetime import date

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from carewise.presentation import api as main_api
from carewise.products.api import build_products_router
from carewise.products.repositories import InMemoryPlannedPurchaseStore

OWNER = "u00122344"          # owns FSA001; its Dental 2026 budget: $400.00, $300.00 spent
OTHER_USER = "u00456781"     # owns FSA005, not FSA001
DENTAL = {"user_id": OWNER, "account_id": "FSA001", "budget_id": "b-fsa001-dental"}


@pytest.fixture
def client():
    app = FastAPI()
    app.include_router(build_products_router(main_api.accounts, main_api.spending,
                                             plans=InMemoryPlannedPurchaseStore(),
                                             today=lambda: date(2026, 11, 17)))
    return TestClient(app)


def add(client, product_id, quantity, **overrides):
    return client.post("/api/products/planned-purchases",
                       json={**DENTAL, "product_id": product_id, "quantity": quantity,
                             **overrides})


def test_page_matches_the_wireframe_budget(client):
    reply = client.get("/api/products/page", params=DENTAL)
    assert reply.status_code == 200
    budget = reply.json()["budget"]
    assert (budget["category_name"], budget["amount"], budget["spent"], budget["remaining"]) == (
        "Dental", "400.00", "300.00", "100.00")


def test_page_lists_eligible_dental_products_only(client):
    names = [p["name"] for p in client.get("/api/products/page", params=DENTAL).json()["products"]]
    assert "Dental night guard" in names
    assert "Whitening strips" not in names          # fsa_eligible = false in the catalog
    assert "Reading glasses" not in names           # vision, not dental


def test_wireframe_plan_leaves_42_03(client):
    add(client, "p-night-guard", 1)
    add(client, "p-pain-gel", 1)
    data = add(client, "p-pain-gel", 1).json()
    assert data["budget"]["planned"] == "57.97"
    assert data["budget"]["left_after_plan"] == "42.03"
    assert data["message"] == ("Tooth pain relief gel was already in this budget. "
                               "Quantity increased from 1 to 2.")
    cold_sore = next(p for p in data["products"] if p["product_id"] == "p-cold-sore")
    assert cold_sore["max_quantity_that_fits"] == 2


@pytest.mark.parametrize("product_id, quantity", [
    ("p-whitening", 1),      # not FSA eligible (I1)
    ("p-pain-gel", 0),       # quantity below 1 (I2)
    ("p-pain-gel", -1),
    ("p-nope", 1),           # not in the catalog
])
def test_domain_rule_refusal_is_400_and_saves_nothing(client, product_id, quantity):
    reply = add(client, product_id, quantity)
    assert reply.status_code == 400
    assert client.get("/api/products/page", params=DENTAL).json()["planned_purchases"] == []


@pytest.mark.parametrize("body", [
    {"product_id": "p-pain-gel"},                           # quantity missing
    {"product_id": "p-pain-gel", "quantity": "two"},        # quantity not a number
    {"quantity": 1},                                        # product missing
])
def test_malformed_add_request_is_422(client, body):
    reply = client.post("/api/products/planned-purchases", json={**DENTAL, **body})
    assert reply.status_code == 422


def test_page_without_a_budget_id_is_422(client):
    params = {k: v for k, v in DENTAL.items() if k != "budget_id"}
    assert client.get("/api/products/page", params=params).status_code == 422


def test_budget_list_with_a_bad_date_is_422(client):
    reply = client.get("/api/products/budgets", params={"user_id": OWNER, "as_of": "not-a-date"})
    assert reply.status_code == 422


def test_other_user_gets_403(client):
    assert client.get("/api/products/page", params={**DENTAL, "user_id": OTHER_USER}).status_code == 403
    assert add(client, "p-pain-gel", 1, user_id=OTHER_USER).status_code == 403


@pytest.mark.parametrize("field, value", [("account_id", "FSA999"), ("budget_id", "b-nope")])
def test_unknown_account_or_budget_is_404(client, field, value):
    assert client.get("/api/products/page", params={**DENTAL, field: value}).status_code == 404


def test_main_app_serves_the_products_page():
    reply = TestClient(main_api.app).get("/api/products/page", params=DENTAL)
    assert reply.status_code == 200


def test_budget_list_for_the_picker(client):
    reply = client.get("/api/products/budgets", params={"user_id": OWNER, "as_of": "2026-11-17"})
    assert reply.status_code == 200
    budgets = reply.json()
    current = [b for b in budgets if b["current"]]
    assert len(current) == 3                       # FSA001's 2026 budgets: Dental, Vision, Rx
    assert budgets[0]["budget_id"] == "b-fsa001-dental"
    assert sorted({b["year"] for b in budgets}, reverse=True) == [2026, 2025, 2024, 2023]
    assert {b["account_id"] for b in budgets} == {"FSA001"}


def test_budget_list_for_unknown_user_is_empty(client):
    assert client.get("/api/products/budgets", params={"user_id": "u99999999"}).json() == []


# ---- the browser may POST from the dev server, but not from other sites ----------------

def _preflight(origin):
    return TestClient(main_api.app).options("/api/products/planned-purchases", headers={
        "Origin": origin, "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type"})


def test_cors_allows_post_from_the_vite_dev_server():
    reply = _preflight("http://localhost:5173")
    assert reply.status_code == 200
    assert "POST" in reply.headers["access-control-allow-methods"]


def test_cors_refuses_post_from_another_site():
    reply = _preflight("http://evil.example")
    assert reply.status_code == 400
    assert "access-control-allow-origin" not in reply.headers


# ---- FR-16: PUT changes the quantity, DELETE removes the product ---------------------

def change(client, product_id, quantity, **overrides):
    return client.put(f"/api/products/planned-purchases/{product_id}",
                      json={**DENTAL, "quantity": quantity, **overrides})


def remove(client, product_id, **overrides):
    return client.delete(f"/api/products/planned-purchases/{product_id}",
                         params={**DENTAL, **overrides})


def test_put_sets_the_quantity(client):
    add(client, "p-night-guard", 2)
    reply = change(client, "p-night-guard", 1)
    assert reply.status_code == 200
    data = reply.json()
    assert data["planned_purchases"][0]["quantity"] == 1
    assert data["budget"]["planned"] == "39.99"
    assert data["budget"]["left_after_plan"] == "60.01"
    assert "message" not in data


def test_put_below_one_is_400_and_keeps_the_plan(client):
    add(client, "p-night-guard", 2)
    reply = change(client, "p-night-guard", 0)
    assert reply.status_code == 400
    assert "Remove the purchase instead" in reply.json()["detail"]
    plan = client.get("/api/products/page", params=DENTAL).json()["planned_purchases"]
    assert plan[0]["quantity"] == 2


def test_put_with_a_missing_quantity_is_422(client):
    add(client, "p-night-guard", 1)
    reply = client.put("/api/products/planned-purchases/p-night-guard", json=DENTAL)
    assert reply.status_code == 422


def test_delete_removes_the_product(client):
    add(client, "p-night-guard", 1)
    add(client, "p-pain-gel", 2)
    reply = remove(client, "p-night-guard")
    assert reply.status_code == 200
    data = reply.json()
    assert [p["product_id"] for p in data["planned_purchases"]] == ["p-pain-gel"]
    assert data["budget"]["planned"] == "17.98"
    assert data["message"] == "Removed Dental night guard from this budget."


@pytest.mark.parametrize("missing", ["user_id", "account_id", "budget_id"])
def test_delete_without_a_required_id_is_422_and_keeps_the_plan(client, missing):
    add(client, "p-night-guard", 1)
    params = {k: v for k, v in DENTAL.items() if k != missing}
    reply = client.delete("/api/products/planned-purchases/p-night-guard", params=params)
    assert reply.status_code == 422
    assert len(client.get("/api/products/page", params=DENTAL).json()["planned_purchases"]) == 1


def test_change_or_remove_a_product_not_in_the_plan_is_404(client):
    assert change(client, "p-night-guard", 2).status_code == 404
    assert remove(client, "p-night-guard").status_code == 404


def test_other_user_cannot_change_or_remove_403(client):
    add(client, "p-night-guard", 1)
    assert change(client, "p-night-guard", 5, user_id=OTHER_USER).status_code == 403
    assert remove(client, "p-night-guard", user_id=OTHER_USER).status_code == 403


def test_main_app_allows_put_and_delete_from_the_dev_server():
    client = TestClient(main_api.app)
    for method in ("PUT", "DELETE"):
        reply = client.options("/api/products/planned-purchases/p-night-guard", headers={
            "Origin": "http://localhost:5173", "Access-Control-Request-Method": method})
        assert reply.status_code == 200
        assert method in reply.headers["access-control-allow-methods"]


# ---- the three planning rules, over HTTP (all 400, nothing saved) ---------------------

def test_vision_product_into_dental_budget_is_400(client):
    reply = add(client, "p-reading-glasses", 1)
    assert reply.status_code == 400
    assert reply.json()["detail"] == ("Reading glasses is a Vision product. "
                                      "It can't be added to a Dental budget.")
    assert client.get("/api/products/page", params=DENTAL).json()["planned_purchases"] == []


def test_adding_to_a_2023_budget_is_400(client):
    reply = add(client, "p-night-guard", 1, budget_id="b-fsa001-2023-dental")
    assert reply.status_code == 400
    assert "The 2023 plan year ended on Dec 31, 2023" in reply.json()["detail"]


def test_as_of_after_the_year_closes_it_for_put_and_delete(client):
    add(client, "p-night-guard", 2)
    late = {"as_of": "2027-01-05"}
    assert change(client, "p-night-guard", 3, **late).status_code == 400
    assert remove(client, "p-night-guard", **late).status_code == 400
    plan = client.get("/api/products/page", params=DENTAL).json()["planned_purchases"]
    assert plan[0]["quantity"] == 2


@pytest.mark.parametrize("quantity", [100, 1_000_000])
def test_more_than_99_is_400(client, quantity):
    reply = add(client, "p-night-guard", quantity)
    assert reply.status_code == 400
    assert reply.json()["detail"] == "You can plan at most 99 of one product."

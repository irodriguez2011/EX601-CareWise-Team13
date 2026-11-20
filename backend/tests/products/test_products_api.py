"""HTTP layer of the MVP Products page, on the committed JSON mock data (data/*.json).

Each test builds its own app with a fresh plan store, so tests never share a plan.
One test checks the real app (presentation/api.py) mounts the router.
"""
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
                                             plans=InMemoryPlannedPurchaseStore()))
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

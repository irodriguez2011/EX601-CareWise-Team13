"""HTTP endpoints for the MVP Products page (FR-11, FR-14, FR-15; ADR-0003).

presentation/api.py mounts this router with one line; everything else lives here.

  GET  /api/products/budgets?user_id=[&as_of=]              the user's budgets (budget picker)
  GET  /api/products/page?user_id=&account_id=&budget_id=   the page for one budget
  POST /api/products/planned-purchases                       add a product (JSON body)
  PUT  /api/products/planned-purchases/{product_id}          change its quantity (JSON body)
  DELETE /api/products/planned-purchases/{product_id}?user_id=&account_id=&budget_id=
                                                             remove it from the plan

Errors use the same codes as the dashboard: 403 not this user's account, 404 unknown
account or budget or a product not in the plan, 400 a rule refused the change (not
eligible, quantity < 1 or > 99, product from another category, plan year has ended).
Writes take an optional as_of (the date treated as today), like GET /budgets.
"""
from __future__ import annotations

from datetime import date
from pathlib import Path
from typing import Callable

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from carewise.domain.repositories import FSARepository
from carewise.domain.spending_service import SpendingService

from .page import ProductPageController
from .repositories import (
    InMemoryPlannedPurchaseStore, JsonProductRepository, PlannedPurchaseStore, ProductRepository,
)

DEFAULT_CATALOG = Path(__file__).with_name("catalog.json")


class AddPlannedPurchase(BaseModel):
    user_id: str
    account_id: str
    budget_id: str
    product_id: str
    quantity: int
    as_of: date | None = None        # test-only "today", as on the other endpoints


class ChangeQuantity(BaseModel):
    user_id: str
    account_id: str
    budget_id: str
    quantity: int
    as_of: date | None = None


def _reply(action: Callable[..., dict], *args) -> dict:
    try:
        return action(*args)
    except PermissionError as error:
        raise HTTPException(status_code=403, detail=str(error))
    except LookupError as error:      # account, budget, or product not in the plan
        raise HTTPException(status_code=404, detail=f"not found: {error}")
    except ValueError as error:                  # I1, I2, unknown product
        raise HTTPException(status_code=400, detail=str(error))


def build_products_router(accounts: FSARepository, spending: SpendingService,
                          products: ProductRepository | None = None,
                          plans: PlannedPurchaseStore | None = None,
                          today=date.today) -> APIRouter:
    controller = ProductPageController(
        accounts, products or JsonProductRepository(DEFAULT_CATALOG),
        plans or InMemoryPlannedPurchaseStore(), spending, today=today)
    router = APIRouter(prefix="/api/products")

    @router.get("/budgets")
    def list_my_budgets(user_id: str, as_of: date | None = None):
        return controller.list_budgets(user_id, as_of)

    @router.get("/page")
    def get_products_page(user_id: str, account_id: str, budget_id: str):
        return _reply(controller.open_page, user_id, account_id, budget_id)

    @router.post("/planned-purchases")
    def add_planned_purchase(body: AddPlannedPurchase):
        return _reply(controller.add_product, body.user_id, body.account_id, body.budget_id,
                      body.product_id, body.quantity, body.as_of)

    @router.put("/planned-purchases/{product_id}")
    def change_planned_quantity(product_id: str, body: ChangeQuantity):
        return _reply(controller.change_quantity, body.user_id, body.account_id,
                      body.budget_id, product_id, body.quantity, body.as_of)

    @router.delete("/planned-purchases/{product_id}")
    def remove_planned_purchase(product_id: str, user_id: str, account_id: str, budget_id: str,
                                as_of: date | None = None):
        return _reply(controller.remove_product, user_id, account_id, budget_id, product_id,
                      as_of)

    return router

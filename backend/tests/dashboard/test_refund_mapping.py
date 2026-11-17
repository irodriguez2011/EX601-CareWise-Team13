"""Gap G2 (DASH-ADR-016): an FDX CREDIT transaction is a refund. It loads as a negative
amount, so it reduces spent; it is written back as CREDIT with a positive amount."""
from decimal import Decimal

import pytest

from carewise.data.mapping import transaction_from_fdx, transaction_to_fdx


def fdx(memo, amount="30.00"):
    return {"depositTransaction": {
        "transactionId": "t-1", "accountId": "FSA001", "postedTimestamp": "2026-03-09T00:00:00Z",
        "description": "Pharmacy refund", "amount": amount, "debitCreditMemo": memo,
        "carewise": {"categoryId": "c-medical"}}}


def test_debit_loads_as_a_positive_amount():
    assert Decimal(transaction_from_fdx(fdx("DEBIT"))["amount"]) == Decimal("30.00")


def test_credit_loads_as_a_negative_amount():
    assert Decimal(transaction_from_fdx(fdx("CREDIT"))["amount"]) == Decimal("-30.00")


def test_unknown_memo_is_rejected():
    with pytest.raises(ValueError):
        transaction_from_fdx(fdx("MEMO"))


@pytest.mark.parametrize("memo", ["DEBIT", "CREDIT"])
def test_round_trip_keeps_debit_or_credit(memo):
    doc = transaction_from_fdx(fdx(memo))
    back = transaction_to_fdx(doc)["depositTransaction"]
    assert (back["debitCreditMemo"], back["amount"]) == (memo, "30.00")

"""Copies the database into the JSON cache files (PostgreSQL -> JSON), in the FDX
layout described in mapping.py (DASH-ADR-013)."""
import json
import os
import tempfile
from datetime import date
from decimal import Decimal
from pathlib import Path

from .database import DatabaseConnection
from .mapping import account_to_fdx, transaction_to_fdx, user_to_fdx_extension
from .postgres_repositories import (
    fetch_account_documents, fetch_transaction_documents, fetch_user_documents,
)


def _jsonable(value):
    """Dates become ISO text and Decimals text, so money never turns into a float."""
    if isinstance(value, dict):
        return {k: _jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_jsonable(v) for v in value]
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, Decimal):
        return str(value)
    return value


def write_json_atomically(file_path: str | Path, payload: dict) -> None:
    """Write a temp file, then rename it over the target: a crash keeps the old file."""
    target = Path(file_path)
    fd, tmp_path = tempfile.mkstemp(dir=target.parent, suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(_jsonable(payload), handle, indent=2)
            handle.write("\n")
        os.replace(tmp_path, target)
    except BaseException:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
        raise


def export_accounts(connection: DatabaseConnection, file_path: str | Path) -> None:
    users = fetch_user_documents(connection)
    write_json_atomically(file_path, {
        "accounts": [account_to_fdx(a) for a in fetch_account_documents(connection)],
        "carewise": {"users": [user_to_fdx_extension(u) for u in users]},
    })


def export_transactions(connection: DatabaseConnection, file_path: str | Path) -> None:
    write_json_atomically(file_path, {
        "transactions": [transaction_to_fdx(t) for t in fetch_transaction_documents(connection)]})

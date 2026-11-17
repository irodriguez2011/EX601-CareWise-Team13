"""Error log for the FastAPI app (DASH-ADR-015).

Each test points the log at a temporary folder and reads api.log back.
Uses the committed JSON cache (data/*.json); no server, no PostgreSQL.
"""
import pytest
from fastapi.testclient import TestClient

from carewise.presentation import api

USER = "u00122344"


@pytest.fixture
def log_file(tmp_path):
    path = api.configure_logging(tmp_path)
    yield path
    api.configure_logging(tmp_path)  # close the handler before tmp_path is removed


@pytest.fixture
def client():
    return TestClient(api.app, raise_server_exceptions=False)


def read(path):
    for handler in api.logger.handlers:
        handler.flush()
    return path.read_text(encoding="utf-8") if path.exists() else ""


def test_success_writes_nothing(client, log_file):
    reply = client.get("/api/dashboard", params={"user_id": USER, "account_id": "FSA001",
                                                 "as_of": "2026-10-16"})
    assert reply.status_code == 200
    assert read(log_file) == ""


def test_404_is_logged_as_warning(client, log_file):
    reply = client.get("/api/dashboard", params={"user_id": USER, "account_id": "FSA999"})
    assert reply.status_code == 404
    assert reply.json() == {"detail": "not found: FSA999"}  # reply unchanged
    line = read(log_file)
    assert "WARNING" in line
    assert "GET /api/dashboard?user_id=u00122344&account_id=FSA999 -> 404 not found: FSA999" in line


def test_403_is_logged_as_warning(client, log_file):
    reply = client.get("/api/dashboard", params={"user_id": USER, "account_id": "FSA005"})   # Linda's account
    assert reply.status_code == 403
    text = read(log_file)
    assert "WARNING" in text and "-> 403 user may not view this account" in text


def test_unknown_route_404_is_logged(client, log_file):
    assert client.get("/api/nope").status_code == 404
    assert "GET /api/nope -> 404 Not Found" in read(log_file)


def test_422_validation_error_is_logged(client, log_file):
    reply = client.get("/api/dashboard", params={"user_id": USER, "account_id": "FSA001",
                                                 "year": "abc"})
    assert reply.status_code == 422
    assert "detail" in reply.json()  # FastAPI's normal validation reply
    text = read(log_file)
    assert "WARNING" in text and "-> 422" in text and "year" in text


def test_unexpected_error_is_logged_with_traceback(client, log_file, monkeypatch):
    class Broken:
        def find_account(self, account_id):
            raise RuntimeError("database down")

    monkeypatch.setattr(api, "accounts", Broken())
    reply = client.get("/api/dashboard", params={"user_id": USER, "account_id": "FSA001"})
    assert reply.status_code == 500
    assert reply.json() == {"detail": "Internal server error"}  # no internals leaked
    text = read(log_file)
    assert "ERROR" in text and "-> 500 database down" in text
    assert "Traceback" in text and "RuntimeError: database down" in text


def test_log_dir_comes_from_environment(tmp_path, monkeypatch):
    monkeypatch.setenv("CAREWISE_LOG_DIR", str(tmp_path / "custom"))
    path = api.configure_logging()
    assert path == tmp_path / "custom" / "api.log"
    api.configure_logging(tmp_path)

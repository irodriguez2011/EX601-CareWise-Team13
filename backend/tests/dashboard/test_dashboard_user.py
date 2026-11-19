"""/api/dashboard names whose account is shown ("Welcome back, Maria" in the header).

Read-only GETs on the committed data/accounts.json.
"""
from fastapi.testclient import TestClient

from carewise.presentation import api


def dashboard(user_id, account_id, as_of="2026-10-16"):
    return TestClient(api.app).get("/api/dashboard", params={
        "user_id": user_id, "account_id": account_id, "as_of": as_of})


def test_dashboard_sends_the_users_id_and_name():
    reply = dashboard("u00122344", "FSA001")
    assert reply.status_code == 200
    assert reply.json()["user"] == {"user_id": "u00122344", "name": "Maria Santos"}


def test_each_persona_gets_their_own_name():
    assert dashboard("u00847265", "FSA009").json()["user"]["name"] == "John Doe"
    assert dashboard("u00563201", "FSA007", "2027-01-10").json()["user"]["name"] == "Alex Rivera"


def test_accounts_list_keeps_its_shape():
    reply = TestClient(api.app).get("/api/accounts", params={"user_id": "u00122344"})
    assert reply.json() == [{"account_id": "FSA001", "account_number": "****4821",
                             "account_status": "active"}]

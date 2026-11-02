"""sql/schema.sql enforces the same rules as the domain classes (defense in depth).

PostgreSQL only: runs when CAREWISE_TEST_DSN is set (see conftest.py).
"""
import pytest

psycopg_errors = pytest.importorskip("psycopg.errors")
Violation = psycopg_errors.IntegrityError

pytestmark = pytest.mark.usefixtures("database")


@pytest.fixture
def db(database):
    return database


def test_every_domain_entity_has_a_table(db):
    tables = {r["table_name"] for r in db.connect().fetch_all(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = %s",
        (db.schema,))}
    db.close()

    assert tables == {
        "users", "spending_categories", "fsa_accounts", "plan_years", "grace_periods",
        "category_budgets", "transactions"}


def test_no_derived_value_is_stored(db):
    """ADR-003: spent, remaining and deadline notices are calculated."""
    columns = {r["column_name"] for r in db.connect().fetch_all(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = %s "
        "AND table_name IN ('plan_years', 'category_budgets', 'fsa_accounts')",
        (db.schema,))}
    db.close()

    assert not columns & {"spent", "spent_amount", "remaining", "remaining_amount",
                          "available_balance", "total_planned", "amount_spent"}


def insert_budget(db, amount, threshold, start="2026-01-01", end="2026-12-31",
                  budget_id="bx", plan_year="FSA004-2026"):
    db.execute(
        "INSERT INTO category_budgets (budget_id, plan_year_id, category_id, budget_amount, "
        "alert_threshold, start_date, end_date) VALUES (%s, %s, %s, %s, %s, %s, %s)",
        (budget_id, plan_year, "c-dental", amount, threshold, start, end))


def test_valid_budget_is_accepted(db):
    insert_budget(db, 100, 50)


@pytest.mark.parametrize("amount, threshold", [
    (0, 50), (-1, 50), (100, 0), (100, -1), (100, 100.01)])
def test_budget_rules_1_and_2_are_enforced(db, amount, threshold):
    with pytest.raises(Violation):
        insert_budget(db, amount, threshold)


def test_budget_threshold_of_exactly_100_is_accepted(db):
    insert_budget(db, 100, 100)


def test_budget_cannot_end_before_it_starts(db):
    with pytest.raises(Violation):
        insert_budget(db, 100, 50, start="2026-12-31", end="2026-01-01")


def test_plan_year_cannot_end_before_it_starts(db):
    with pytest.raises(Violation):
        db.execute("INSERT INTO plan_years VALUES (%s, %s, %s, %s, %s, %s)",
                   ("p", "FSA004", 2030, 100, "2030-12-31", "2030-01-01"))


def test_negative_plan_year_total_is_rejected(db):
    with pytest.raises(Violation):
        db.execute("INSERT INTO plan_years VALUES (%s, %s, %s, %s, %s, %s)",
                   ("p", "FSA004", 2030, -1, "2030-01-01", "2030-12-31"))


def test_account_has_one_plan_year_per_year_number(db):
    with pytest.raises(Violation):
        db.execute("INSERT INTO plan_years VALUES (%s, %s, %s, %s, %s, %s)",
                   ("dup", "FSA004", 2026, 100, "2026-01-01", "2026-12-31"))


def test_plan_year_has_at_most_one_grace_period(db):
    with pytest.raises(Violation):
        db.execute("INSERT INTO grace_periods VALUES (%s, %s, %s, %s)",
                   ("g2", "FSA002-2026", "2027-04-01", "2027-06-30"))


def test_grace_period_cannot_end_before_it_starts(db):
    with pytest.raises(Violation):
        db.execute("INSERT INTO grace_periods VALUES (%s, %s, %s, %s)",
                   ("g3", "FSA004-2026", "2027-03-31", "2027-01-01"))


@pytest.mark.parametrize("status", ["active", "closed"])
def test_account_status_values_accepted(db, status):
    db.execute("INSERT INTO fsa_accounts VALUES (%s, %s, %s, %s)",
               ("FSAX", "****0000", "u00789120", status))


def test_unknown_account_status_is_rejected(db):
    with pytest.raises(Violation):
        db.execute("INSERT INTO fsa_accounts VALUES (%s, %s, %s, %s)",
                   ("FSAX", "****0000", "u00789120", "frozen"))


def test_account_must_belong_to_an_existing_user(db):
    with pytest.raises(Violation):
        db.execute("INSERT INTO fsa_accounts VALUES (%s, %s, %s, %s)",
                   ("FSAX", "****0000", "ghost", "active"))


def test_transaction_must_belong_to_an_existing_account_and_category(db):
    sql = ("INSERT INTO transactions (transaction_id, account_id, category_id, amount, "
           "transaction_date) VALUES (%s, %s, %s, %s, %s)")
    with pytest.raises(Violation):
        db.execute(sql, ("tx1", "FSA999", "c-dental", 10, "2026-01-01"))
    with pytest.raises(Violation):
        db.execute(sql, ("tx2", "FSA001", "c-ghost", 10, "2026-01-01"))


def test_transaction_amount_cannot_be_negative(db):
    with pytest.raises(Violation):
        db.execute("INSERT INTO transactions (transaction_id, account_id, category_id, amount, "
                   "transaction_date) VALUES (%s, %s, %s, %s, %s)",
                   ("tx3", "FSA001", "c-dental", -5, "2026-01-01"))

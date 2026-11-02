"""
CareWise dashboard tests: balance, history, budgets display and deadline message
===============================================================================

Scope (Checkpoint 1): the dashboard slice only.
  FR-01 balance (total, spent, remaining) for the selected account and year
  FR-02 balance history, at most 3 earlier plan years
  FR-03 deadline notification within 90 days of the deadline
  FR-04 notification during an approved grace period, using its end date
  FR-05 the budgets list on the dashboard (display and alert flags only;
        the budget rules themselves are in section 11)
  Not covered here: creating or editing budgets, alert storage, products
  (other slices; DASH-ADR-003).

Test levels
  Black box   expected values are written by hand in tests/expected.py and in
              the parametrize tables; they are not computed by the code.
  White box   CFG path tests for DeadlineNotification.evaluate() (N1-N12), and
              call-level checks (spending is fetched once, nothing is read for
              an unauthorized user, the domain imports no other layer).
  Boundary    0/90/91 days, $0.00/$0.01, plan-year first/last day, grace
              first/last day, history limits 0/1/3/4.
  Edge        zero/overspent balance, no plan year, no accounts, unknown ids,
              wrong owner, non-calendar plan year, corrupt or missing cache.

Data path under test: sql/schema.sql + sql/account.sql (PostgreSQL dummy data)
-> JSON cache files (FDX layout) -> repositories -> SpendingService ->
DashboardController -> view. Controller tests run on the committed JSON cache; with
CAREWISE_TEST_DSN set they also run on PostgreSQL, so both sources must give the
same answers.
Test users: Maria (FSA001, FSA002), Jordan (FSA003, FSA004),
Linda (FSA005, FSA006) and Sam (no accounts). See sql/account.sql.

PROJECT ADAPTATION (done for CareWise Checkpoint 1)
---------------------------------------------------
1. Imports point at the real `carewise` package (src/carewise); the earlier
   `your_app_module` placeholder and the stand-in classes are gone.
2. The old fixtures `client`, `client_with_active_grace_period` and
   `historical_balance_service` were Flask-style. The Section 10 stack is a
   React front end over a Python domain, so HTML ids cannot be tested from
   pytest. "Notification above the balance" is tested as the order of the
   view calls (RecordingDashboard in conftest.py); the JSON the React page
   receives is tested in test_api.py.
3. Fixtures (conftest.py): `json_cache` is the committed data/*.json, `backend`
   yields the repositories built on it. `database` loads sql/schema.sql +
   sql/account.sql into a throwaway PostgreSQL schema and needs
       CAREWISE_TEST_DSN=postgresql://user@localhost/carewise pytest
   Tests that need it are skipped without the DSN.
4. Tests marked `assumption` pin choices the PDF does not state. Confirm them,
   then edit the expected values. Skip them with:  pytest -m "not assumption"
5. Message wording follows the Screen 1 table: "$500 expires in 30 days.
   Deadline Dec 31, 2026." FR-03's example says "Dec 30, 2026", which conflicts
   with the Dec 31 deadline used everywhere else.
6. Run:  pip install -r requirements.txt  &&  pytest
"""

import ast
import inspect
import json
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

import pytest

import carewise.domain.models as models_module
import carewise.domain.repositories as repositories_module
import carewise.domain.spending_service as spending_module
from carewise.data.database import DatabaseConnection, opened
from carewise.data.json_export import export_accounts, export_transactions, write_json_atomically
from carewise.data.mapping import (
    account_from_fdx, account_to_fdx, as_date, transaction_from_fdx, transaction_to_fdx,
    transactions_from_documents,
)
from carewise.data.json_repositories import JsonFSARepository, JsonTransactionRepository
from carewise.data.postgres_repositories import (
    PostgresFSARepository, PostgresTransactionRepository,
)
from carewise.domain.models import (
    AccountNotFoundError, BalanceType, CategoryBudget, DeadlineNotification, FSAAccount,
    GracePeriod, PlanYear, PlanYearNotFoundError, SpendingCategory, Transaction, User,
)
from carewise.domain.repositories import FSARepository, TransactionRepository
from carewise.domain.spending_service import SpendingService
from carewise.presentation.dashboard_controller import DashboardController

from conftest import DATA_DIR, RecordingDashboard
from expected import (
    ALL_ACCOUNTS, EXPECTED, GRACE_TODAY, OWNER, TODAY, USER_ACCOUNTS, USERS,
)


# ---------------------------------------------------------------------------
# Shared test data and helpers
# ---------------------------------------------------------------------------

GRACE = GracePeriod(
    date(2027, 1, 1),
    date(2027, 3, 31),
)


def run(as_of, remaining, grace=None):
    """Create a 2026 plan year, evaluate its notification, and return state."""
    plan_year = PlanYear(
        "py",
        2026,
        Decimal("7500"),
        date(2026, 1, 1),
        date(2026, 12, 31),
        grace_period=grace,
    )

    notification = DeadlineNotification()
    result = notification.evaluate(
        plan_year,
        Decimal(remaining),
        as_of,
    )
    return result, notification


def make_year(year, total="1000", grace=None):
    return PlanYear(f"py{year}", year, Decimal(total), date(year, 1, 1),
                    date(year, 12, 31), grace_period=grace)


def tx(amount, when, account="A1", category="c-dental", n=[0]):
    n[0] += 1
    return Transaction(f"t{n[0]}", account, category, Decimal(amount), when)


# ===========================================================================
# 1. DeadlineNotification.evaluate(): CFG branch-coverage tests (white box)
#    Six feasible paths covering 12/12 branches
# ===========================================================================

def test_path1_no_grace_positive_balance_within_notification_window():
    """
    CFG Path 1:
    N1-N2(F)-N6-N7(T)-N8(T)-N9(T)-N10-N12

    Tests: no grace period; positive remaining balance; deadline is within
    the 0-to-90-day notification window.
    """
    result, notification = run(date(2026, 10, 16), "500")

    assert result is True
    assert notification.deadline == date(2026, 12, 31)
    assert notification.amount_remaining == Decimal("500")
    assert notification.days_left == 76


def test_path2_grace_configured_plan_year_not_ended_zero_balance():
    """
    CFG Path 2:
    N1-N2(T)-N3(F)-N6-N7(F)-N11-N12

    Tests: grace period is configured, plan year has not ended, and the
    remaining balance is zero. Covers the false branch of N3 and N7.
    """
    result, notification = run(
        date(2026, 10, 16),
        "0",
        GRACE,
    )

    assert result is False
    assert notification.deadline == date(2026, 12, 31)
    assert notification.amount_remaining == Decimal("0")
    assert notification.days_left == 76


def test_path3_grace_configured_but_grace_period_inactive():
    """
    CFG Path 3:
    N1-N2(T)-N3(T)-N4(F)-N6-N7(T)-N8(F)-N11-N12

    Tests: plan year has ended, but the configured grace period is no
    longer active. The notification must not be shown.
    """
    result, notification = run(
        date(2027, 4, 1),
        "300",
        GRACE,
    )

    assert result is False
    assert notification.deadline == date(2026, 12, 31)
    assert notification.amount_remaining == Decimal("300")
    assert notification.days_left == -91


def test_path4_active_grace_period_uses_extended_deadline():
    """
    CFG Path 4:
    N1-N2(T)-N3(T)-N4(T)-N5-N6-N7(T)-N8(T)-N9(T)-N10-N12

    Tests: active grace period; deadline is extended to March 31, 2027;
    positive balance and deadline within the notification window.
    """
    result, notification = run(
        date(2027, 1, 15),
        "400",
        GRACE,
    )

    assert result is True
    assert notification.deadline == date(2027, 3, 31)
    assert notification.amount_remaining == Decimal("400")
    assert notification.days_left == 75


def test_path5_deadline_outside_90_day_notification_window():
    """
    CFG Path 5:
    N1-N2(F)-N6-N7(T)-N8(T)-N9(F)-N11-N12

    Tests: positive balance, deadline has not passed, but it is 121 days
    away and therefore outside the 90-day notification window.
    """
    result, notification = run(date(2026, 9, 1), "500")

    assert result is False
    assert notification.deadline == date(2026, 12, 31)
    assert notification.amount_remaining == Decimal("500")
    assert notification.days_left == 121


def test_path6_no_grace_deadline_has_passed():
    """
    CFG Path 6:
    N1-N2(F)-N6-N7(T)-N8(F)-N11-N12

    Tests: no grace period; positive balance; deadline has already passed.
    """
    result, notification = run(date(2027, 1, 10), "500")

    assert result is False
    assert notification.deadline == date(2026, 12, 31)
    assert notification.amount_remaining == Decimal("500")
    assert notification.days_left == -10


# ===========================================================================
# 2. evaluate(): boundary-value and edge tests (black box)
# ===========================================================================

def test_deadline_today_zero_days_remaining_is_notified():
    """Boundary: days_left == 0; lower inclusive notification boundary."""
    result, notification = run(date(2026, 12, 31), "500")

    assert result is True
    assert notification.deadline == date(2026, 12, 31)
    assert notification.amount_remaining == Decimal("500")
    assert notification.days_left == 0


def test_deadline_exactly_90_days_away_is_notified():
    """Boundary: days_left == 90; upper inclusive notification boundary."""
    result, notification = run(date(2026, 10, 2), "500")

    assert result is True
    assert notification.deadline == date(2026, 12, 31)
    assert notification.amount_remaining == Decimal("500")
    assert notification.days_left == 90


def test_deadline_91_days_away_is_not_notified():
    """Boundary: days_left == 91; just outside the 90-day window."""
    result, notification = run(date(2026, 10, 1), "500")

    assert result is False
    assert notification.deadline == date(2026, 12, 31)
    assert notification.amount_remaining == Decimal("500")
    assert notification.days_left == 91


def test_zero_remaining_balance_without_grace_is_not_notified():
    """
    Scenario: zero balance with no grace period.
    Complements Path 2 by exercising N7=False on the no-grace route.
    """
    result, notification = run(date(2026, 10, 16), "0")

    assert result is False
    assert notification.deadline == date(2026, 12, 31)
    assert notification.amount_remaining == Decimal("0")
    assert notification.days_left == 76


@pytest.mark.parametrize(
    "days_left, expected",
    [(-365, False), (-1, False), (0, True), (1, True), (45, True),
     (89, True), (90, True), (91, False), (92, False), (364, False)],
)
def test_notification_window_boundaries_by_days_left(days_left, expected):
    """Boundary table around both edges of the 0..90 day window."""
    as_of = date(2026, 12, 31) - timedelta(days=days_left)
    result, notification = run(as_of, "500")

    assert notification.days_left == days_left
    assert result is expected


@pytest.mark.parametrize(
    "remaining, expected",
    [("-0.01", False), ("0", False), ("0.00", False), ("0.01", True),
     ("1", True), ("500.50", True), ("9999999.99", True)],
)
def test_remaining_balance_boundaries(remaining, expected):
    """Boundary: only a balance strictly above $0 is notified."""
    result, notification = run(date(2026, 10, 16), remaining)

    assert result is expected
    assert notification.amount_remaining == Decimal(remaining)


def test_negative_remaining_balance_is_not_notified():
    """Edge: a negative balance (bad data) must never produce a notice."""
    result, _ = run(date(2026, 10, 16), "-500")
    assert result is False


def test_remaining_balance_keeps_decimal_cents():
    """Edge: cents are kept exactly (no float rounding)."""
    _, notification = run(date(2026, 10, 16), "0.10")
    assert notification.amount_remaining == Decimal("0.10")


@pytest.mark.assumption
def test_float_remaining_balance_is_rejected():
    """Assumption: money must be Decimal; a float is a programming error."""
    plan_year = make_year(2026)
    with pytest.raises(TypeError):
        DeadlineNotification().evaluate(plan_year, 500.0, date(2026, 10, 16))


# --- grace-period boundaries (FR-04) ---------------------------------------

@pytest.mark.parametrize(
    "as_of, expected_notice, expected_deadline, expected_days",
    [
        # last day of the plan year: grace not started yet, deadline is Dec 31
        (date(2026, 12, 31), True, date(2026, 12, 31), 0),
        # first day of grace: deadline moves to the grace end
        (date(2027, 1, 1), True, date(2027, 3, 31), 89),
        (date(2027, 1, 15), True, date(2027, 3, 31), 75),
        # last day of grace
        (date(2027, 3, 31), True, date(2027, 3, 31), 0),
        # first day after grace: no notice (path 3)
        (date(2027, 4, 1), False, date(2026, 12, 31), -91),
        (date(2028, 1, 1), False, date(2026, 12, 31), -366),
    ],
)
def test_grace_period_boundaries(as_of, expected_notice, expected_deadline,
                                 expected_days):
    result, notification = run(as_of, "400", GRACE)

    assert result is expected_notice
    assert notification.deadline == expected_deadline
    assert notification.days_left == expected_days


def test_grace_period_with_zero_balance_is_not_notified():
    """Edge: active grace period but nothing left to lose."""
    result, notification = run(date(2027, 1, 15), "0", GRACE)

    assert result is False
    assert notification.deadline == date(2027, 3, 31)


def test_grace_end_far_away_is_outside_notification_window():
    """Edge: a long grace period does not notify until 90 days before its end."""
    long_grace = GracePeriod(date(2027, 1, 1), date(2027, 12, 31))
    result, notification = run(date(2027, 1, 15), "400", long_grace)

    assert result is False
    assert notification.days_left == 350


def test_non_default_plan_year_and_grace_dates_are_supported():
    """Section 1.5: dates are configurable (July-June plan year, 60-day grace)."""
    plan_year = PlanYear("fy", 2026, Decimal("1000"), date(2026, 7, 1),
                         date(2027, 6, 30),
                         grace_period=GracePeriod(date(2027, 7, 1),
                                                  date(2027, 8, 29)))

    on_edge = DeadlineNotification()
    off_edge = DeadlineNotification()

    assert on_edge.evaluate(plan_year, Decimal("100"), date(2027, 4, 1)) is True
    assert on_edge.days_left == 90
    assert off_edge.evaluate(plan_year, Decimal("100"), date(2027, 3, 31)) is False
    assert off_edge.days_left == 91

    in_grace = DeadlineNotification()
    assert in_grace.evaluate(plan_year, Decimal("100"), date(2027, 7, 10)) is True
    assert in_grace.deadline == date(2027, 8, 29)


def test_evaluate_uses_todays_date_when_as_of_is_omitted():
    """Default argument: as_of=None means today."""
    today = date.today()
    plan_year = PlanYear("py", today.year, Decimal("500"),
                         today - timedelta(days=100), today + timedelta(days=30))
    notification = DeadlineNotification()

    assert notification.evaluate(plan_year, Decimal("500")) is True
    assert notification.days_left == 30


def test_evaluate_can_be_repeated_and_replaces_previous_state():
    """Edge: one object evaluated twice reflects only the latest evaluation."""
    notification = DeadlineNotification()
    plan_year = make_year(2026)

    assert notification.evaluate(plan_year, Decimal("500"), date(2026, 10, 16))
    assert not notification.evaluate(plan_year, Decimal("0"), date(2026, 10, 16))

    assert notification.amount_remaining == Decimal("0")
    with pytest.raises(ValueError):
        notification.build_message()


# ===========================================================================
# 3. Alert message: DeadlineNotification.build_message()
# ===========================================================================

MESSAGE_76_DAYS = "$500 expires in 76 days. Deadline Dec 31, 2026."


@pytest.mark.assumption
def test_message_standard_wording():
    _, notification = run(date(2026, 10, 16), "500")

    assert notification.build_message() == MESSAGE_76_DAYS


@pytest.mark.assumption
@pytest.mark.parametrize(
    "as_of, remaining, expected",
    [
        (date(2026, 10, 2), "500", "$500 expires in 90 days. Deadline Dec 31, 2026."),
        (date(2026, 12, 30), "500", "$500 expires in 1 day. Deadline Dec 31, 2026."),
        (date(2026, 12, 31), "500", "$500 expires today. Deadline Dec 31, 2026."),
        (date(2026, 10, 16), "1171", "$1,171 expires in 76 days. Deadline Dec 31, 2026."),
        (date(2026, 10, 16), "1171.5", "$1,171.50 expires in 76 days. Deadline Dec 31, 2026."),
        (date(2026, 10, 16), "0.01", "$0.01 expires in 76 days. Deadline Dec 31, 2026."),
        (date(2026, 10, 16), "1234567.89",
         "$1,234,567.89 expires in 76 days. Deadline Dec 31, 2026."),
    ],
)
def test_message_boundaries_and_money_formatting(as_of, remaining, expected):
    """Singular day, 'today', thousands separator and cents handling."""
    _, notification = run(as_of, remaining)

    assert notification.build_message() == expected


@pytest.mark.assumption
def test_message_uses_grace_period_end_date():
    """FR-04: during grace the message shows the grace end, not Dec 31."""
    _, notification = run(date(2027, 1, 15), "400", GRACE)

    message = notification.build_message()
    assert "Mar 31, 2027" in message
    assert "Dec 31, 2026" not in message
    assert message == "$400 expires in 75 days. Deadline Mar 31, 2027."


@pytest.mark.assumption
def test_message_day_of_month_has_no_leading_zero():
    plan_year = PlanYear("py", 2026, Decimal("100"), date(2026, 2, 1),
                         date(2027, 1, 5))
    notification = DeadlineNotification()
    notification.evaluate(plan_year, Decimal("100"), date(2027, 1, 4))

    assert notification.build_message() == "$100 expires in 1 day. Deadline Jan 5, 2027."


def test_message_requires_an_applicable_notification():
    """No message exists before evaluate() or when evaluate() returned False."""
    fresh = DeadlineNotification()
    with pytest.raises(ValueError):
        fresh.build_message()

    _, outside_window = run(date(2026, 9, 1), "500")
    with pytest.raises(ValueError):
        outside_window.build_message()

    _, zero_balance = run(date(2026, 10, 16), "0")
    with pytest.raises(ValueError):
        zero_balance.build_message()


def test_message_after_deadline_is_not_available():
    _, notification = run(date(2027, 4, 1), "300", GRACE)

    with pytest.raises(ValueError):
        notification.build_message()


# ===========================================================================
# 4. GracePeriod and PlanYear (white box)
# ===========================================================================

def test_grace_period_of_q1_2027_is_90_days_long():
    assert GRACE.length_days() == 90


@pytest.mark.parametrize(
    "start, end, expected",
    [
        (date(2027, 1, 1), date(2027, 1, 1), 1),
        (date(2027, 1, 1), date(2027, 3, 1), 60),
        (date(2028, 1, 1), date(2028, 3, 31), 91),  # leap year
    ],
)
def test_grace_period_length_boundaries(start, end, expected):
    assert GracePeriod(start, end).length_days() == expected


def test_grace_period_rejects_end_before_start():
    with pytest.raises(ValueError):
        GracePeriod(date(2027, 3, 31), date(2027, 1, 1))


@pytest.mark.parametrize(
    "as_of, expected",
    [(date(2026, 12, 31), False), (date(2027, 1, 1), True),
     (date(2027, 2, 14), True), (date(2027, 3, 31), True),
     (date(2027, 4, 1), False)],
)
def test_grace_period_is_active_boundaries(as_of, expected):
    assert GRACE.is_active(as_of) is expected


def test_grace_period_is_active_defaults_to_today():
    today = date.today()
    assert GracePeriod(today, today).is_active() is True
    assert GracePeriod(today + timedelta(days=1),
                       today + timedelta(days=2)).is_active() is False


def test_plan_year_calculate_spent_includes_first_and_last_day_only():
    plan_year = make_year(2026)
    transactions = [
        tx("1", date(2025, 12, 31)),   # day before: excluded
        tx("10", date(2026, 1, 1)),    # first day: included
        tx("100", date(2026, 6, 15)),
        tx("1000", date(2026, 12, 31)),  # last day: included
        tx("10000", date(2027, 1, 1)),  # day after: excluded
    ]

    assert plan_year.calculate_spent(transactions) == Decimal("1110")


def test_plan_year_calculate_spent_with_no_transactions_is_zero():
    assert make_year(2026).calculate_spent([]) == Decimal("0")


def test_plan_year_calculate_spent_is_exact_to_the_cent():
    transactions = [tx("0.10", date(2026, 3, 1)), tx("0.20", date(2026, 3, 2))]

    assert make_year(2026).calculate_spent(transactions) == Decimal("0.30")


@pytest.mark.parametrize(
    "total, spent, remaining",
    [("2000", "829", "1171"), ("1000", "0", "1000"), ("1000", "1000", "0"),
     ("1000", "999.99", "0.01"), ("0", "0", "0")],
)
def test_plan_year_calculate_remaining(total, spent, remaining):
    plan_year = make_year(2026, total)

    assert plan_year.calculate_remaining(Decimal(spent)) == Decimal(remaining)


@pytest.mark.assumption
def test_plan_year_remaining_never_goes_below_zero():
    """Assumption: an overspent year shows $0 remaining, not a negative."""
    assert make_year(2026, "800").calculate_remaining(Decimal("850")) == Decimal("0")


def test_plan_year_rejects_negative_spent_amount():
    with pytest.raises(ValueError):
        make_year(2026).calculate_remaining(Decimal("-0.01"))


@pytest.mark.parametrize(
    "total, start, end",
    [("-1", date(2026, 1, 1), date(2026, 12, 31)),
     ("100", date(2026, 12, 31), date(2026, 1, 1))],
)
def test_plan_year_rejects_invalid_values(total, start, end):
    with pytest.raises(ValueError):
        PlanYear("py", 2026, Decimal(total), start, end)


def test_plan_year_one_day_long_is_valid():
    plan_year = PlanYear("py", 2026, Decimal("0"), date(2026, 5, 5), date(2026, 5, 5))

    assert plan_year.contains(date(2026, 5, 5))
    assert not plan_year.contains(date(2026, 5, 6))



# ===========================================================================
# 5. FSAAccount: ownership, current plan year, history (FR-01, FR-02)
# ===========================================================================

def account_with(plan_years, owner="u1"):
    return FSAAccount("A1", "****0001", owner, "active", plan_years)


@pytest.mark.parametrize(
    "user_id, expected",
    [("u1", True), ("u2", False), ("", False), (None, False), ("U1", False)],
)
def test_is_managed_by(user_id, expected):
    assert account_with([]).is_managed_by(user_id) is expected


@pytest.mark.parametrize(
    "as_of, expected_year",
    [(date(2026, 1, 1), 2026), (date(2026, 10, 16), 2026),
     (date(2026, 12, 31), 2026), (date(2025, 12, 31), 2025),
     (date(2025, 1, 1), 2025)],
)
def test_current_plan_year_includes_first_and_last_day(as_of, expected_year):
    acc = account_with([make_year(2025), make_year(2026)])

    assert acc.get_current_plan_year(as_of).year == expected_year


@pytest.mark.parametrize("as_of", [date(2024, 12, 31), date(2027, 1, 1),
                                   date(2099, 1, 1)])
def test_current_plan_year_is_none_outside_every_plan_year(as_of):
    acc = account_with([make_year(2025), make_year(2026)])

    assert acc.get_current_plan_year(as_of) is None


def test_current_plan_year_is_none_without_plan_years():
    assert account_with([]).get_current_plan_year(date(2026, 10, 16)) is None


def test_current_plan_year_falls_back_to_year_in_active_grace_period():
    acc = account_with([make_year(2025), make_year(2026, grace=GRACE)])

    assert acc.get_current_plan_year(date(2027, 1, 15)).year == 2026
    assert acc.get_current_plan_year(date(2027, 3, 31)).year == 2026
    assert acc.get_current_plan_year(date(2027, 4, 1)) is None


@pytest.mark.assumption
def test_new_plan_year_wins_over_previous_year_grace_period():
    """Assumption: if the next plan year already started, it is the current one.
    Open question for the team: a calendar-year FSA has both at once in Jan-Mar."""
    acc = account_with([make_year(2026, grace=GRACE), make_year(2027)])

    assert acc.get_current_plan_year(date(2027, 1, 15)).year == 2027


def test_current_plan_year_defaults_to_today():
    today = date.today()
    this_year = PlanYear("now", today.year, Decimal("1"),
                         today - timedelta(days=1), today + timedelta(days=1))

    assert account_with([this_year]).get_current_plan_year() is this_year


# --- history: the earlier plan years next to the current one (FR-02) --------

def years_of(plan_years):
    return [p.year for p in plan_years]


@pytest.mark.assumption
@pytest.mark.parametrize(
    "years_present, expected",
    [
        ([2022, 2023, 2024, 2025, 2026], [2025, 2024, 2023]),   # more than 3 earlier
        (list(range(2015, 2027)), [2025, 2024, 2023]),          # many more
        ([2023, 2024, 2025, 2026], [2025, 2024, 2023]),         # exactly 3 earlier
        ([2024, 2025, 2026], [2025, 2024]),                     # 2
        ([2025, 2026], [2025]),                                 # 1
        ([2026], []),                                           # none: only current
        ([], []),
    ],
)
def test_history_is_the_three_earlier_years_newest_first(years_present, expected):
    """Invariant I2 / FR-02, and the wireframe: current year plus 2025, 2024, 2023.
    Assumes the 3 years are in addition to the current year."""
    acc = account_with([make_year(y) for y in years_present])

    assert years_of(acc.get_history(as_of=TODAY)) == expected


@pytest.mark.parametrize(
    "limit, expected",
    [(0, []), (1, [2025]), (2, [2025, 2024]), (3, [2025, 2024, 2023]),
     (4, [2025, 2024, 2023]), (100, [2025, 2024, 2023])],
)
def test_history_limit_boundaries_never_exceed_three(limit, expected):
    """FR-02 is a hard cap: asking for 4 or 100 years still returns 3."""
    acc = account_with([make_year(y) for y in range(2022, 2027)])

    assert years_of(acc.get_history(limit, as_of=TODAY)) == expected


def test_history_rejects_negative_limit():
    with pytest.raises(ValueError):
        account_with([make_year(2026)]).get_history(-1, as_of=TODAY)


def test_history_is_newest_first_even_if_stored_out_of_order():
    acc = account_with([make_year(2024), make_year(2026), make_year(2023),
                        make_year(2025)])

    assert years_of(acc.get_history(as_of=TODAY)) == [2025, 2024, 2023]


def test_history_leaves_out_plan_years_that_have_not_started():
    acc = account_with([make_year(y) for y in range(2024, 2029)])

    assert years_of(acc.get_history(as_of=TODAY)) == [2025, 2024]


@pytest.mark.parametrize("as_of", [date(2026, 1, 1), date(2026, 12, 31)])
def test_history_never_includes_the_current_year_on_its_first_or_last_day(as_of):
    acc = account_with([make_year(y) for y in range(2023, 2027)])

    assert years_of(acc.get_history(as_of=as_of)) == [2025, 2024, 2023]


def test_history_during_grace_period_excludes_the_year_in_grace():
    acc = account_with([make_year(2024), make_year(2025), make_year(2026, grace=GRACE)])

    assert years_of(acc.get_history(as_of=GRACE_TODAY)) == [2025, 2024]


def test_history_after_the_final_deadline_lists_every_earlier_year():
    acc = account_with([make_year(2024), make_year(2025), make_year(2026, grace=GRACE)])

    assert acc.get_current_plan_year(date(2027, 4, 1)) is None
    assert years_of(acc.get_history(as_of=date(2027, 4, 1))) == [2026, 2025, 2024]


def test_history_defaults_to_today():
    year = date.today().year
    acc = account_with([make_year(year - 1), make_year(year)])

    assert years_of(acc.get_history()) == [year - 1]


def test_find_plan_year_by_id():
    acc = account_with([make_year(2025), make_year(2026)])

    assert acc.find_plan_year("py2026").year == 2026
    assert acc.find_plan_year("py1999") is None
    assert acc.find_plan_year("") is None


# ===========================================================================
# 6. SpendingService: spending is derived from transactions (ADR-003, FR-08)
# ===========================================================================

class FakeTransactionRepository(TransactionRepository):
    def __init__(self, transactions=()):
        self.transactions = list(transactions)
        self.calls = []

    def find_for_period(self, account_id, start_date, end_date, category_id=None):
        self.calls.append((account_id, start_date, end_date, category_id))
        return list(self.transactions)


def make_budget(category="c-dental", amount="400", threshold="75", account="A1"):
    return CategoryBudget(f"b-{category}", account, SpendingCategory(category, "Dental"),
                          Decimal(amount), Decimal(threshold),
                          date(2026, 1, 1), date(2026, 12, 31))


def test_spending_service_asks_repository_for_the_plan_year_period():
    repo = FakeTransactionRepository()

    SpendingService(repo).get_plan_year_spent("A1", make_year(2026))

    assert repo.calls == [("A1", date(2026, 1, 1), date(2026, 12, 31), None)]


def test_spending_service_asks_for_the_budgets_category_and_period():
    repo = FakeTransactionRepository()

    SpendingService(repo).get_budget_spent(make_budget("c-vision"))

    assert repo.calls == [("A1", date(2026, 1, 1), date(2026, 12, 31), "c-vision")]


def test_spending_service_ignores_transactions_of_other_accounts():
    """Even if a repository leaks another account's rows, they are not counted."""
    repo = FakeTransactionRepository([
        tx("100", date(2026, 3, 1), account="A1"),
        tx("999", date(2026, 3, 1), account="A2"),
    ])

    assert SpendingService(repo).get_plan_year_spent("A1", make_year(2026)) == Decimal("100")
    assert SpendingService(repo).get_budget_spent(make_budget()) == Decimal("100")


def test_spending_service_ignores_transactions_outside_the_plan_year():
    repo = FakeTransactionRepository([
        tx("100", date(2026, 3, 1)),
        tx("50", date(2025, 12, 31)),
        tx("70", date(2027, 1, 1)),
    ])

    assert SpendingService(repo).get_plan_year_spent("A1", make_year(2026)) == Decimal("100")


def test_spending_service_budget_counts_only_its_own_category():
    repo = FakeTransactionRepository([
        tx("100", date(2026, 3, 1), category="c-dental"),
        tx("60", date(2026, 3, 2), category="c-vision"),
    ])

    assert SpendingService(repo).get_budget_spent(make_budget("c-dental")) == Decimal("100")


def test_spending_service_with_no_transactions_returns_zero():
    service = SpendingService(FakeTransactionRepository())

    assert service.get_plan_year_spent("A1", make_year(2026)) == Decimal("0")
    assert service.get_budget_spent(make_budget()) == Decimal("0")


@pytest.mark.parametrize(
    "account_id, year, expected",
    [("FSA001", 2026, "829"), ("FSA001", 2025, "1840"), ("FSA001", 2024, "1975"),
     ("FSA001", 2023, "1800"), ("FSA001", 2022, "1000"), ("FSA002", 2026, "1000"),
     ("FSA003", 2026, "1000"), ("FSA004", 2026, "0"), ("FSA005", 2026, "850")],
)
def test_spending_from_dummy_data_matches_hand_calculated_totals(
        backend, account_id, year, expected):
    fsa_repo, tx_repo = backend
    plan_year = next(p for p in fsa_repo.find_account(account_id).plan_years
                     if p.year == year)

    spent = SpendingService(tx_repo).get_plan_year_spent(account_id, plan_year)

    assert spent == Decimal(expected)


@pytest.mark.parametrize(
    "budget_id, expected",
    [("b-fsa001-dental", "300"), ("b-fsa001-vision", "150"),
     ("b-fsa001-other", "30"), ("b-fsa005-dental", "850")],
)
def test_budget_spending_from_dummy_data(backend, budget_id, expected):
    fsa_repo, tx_repo = backend
    account_id = "FSA001" if "fsa001" in budget_id else "FSA005"
    budgets = [b for p in fsa_repo.find_account(account_id).plan_years for b in p.budgets]
    budget = next(b for b in budgets if b.budget_id == budget_id)

    assert SpendingService(tx_repo).get_budget_spent(budget) == Decimal(expected)


# ===========================================================================
# 7. Data path: PostgreSQL (schema.sql + account.sql) -> JSON cache (FDX layout)
#    -> repositories. Tests that need PostgreSQL use the `database` fixture and
#    are skipped without CAREWISE_TEST_DSN.
# ===========================================================================

def snapshot(account):
    """Comparable summary of an account, including plan years, grace and budgets."""
    return (
        account.account_id, account.account_number, account.user_id,
        account.account_status,
        sorted(
            (p.plan_year_id, p.year, p.total_amount, p.start_date, p.end_date,
             p.grace_period and (p.grace_period.start_date, p.grace_period.end_date),
             sorted((b.budget_id, b.category.category_id, b.category.category_name,
                     b.budget_amount, b.alert_threshold, b.start_date, b.end_date)
                    for b in p.budgets))
            for p in account.plan_years
        ),
    )


def cache_accounts(json_cache):
    return json.loads(json_cache[0].read_text())


def descriptors(document):
    return [next(iter(item.values())) for item in document]


def test_cache_holds_every_dummy_user_account_and_transaction(json_cache):
    accounts = cache_accounts(json_cache)
    transactions = json.loads(json_cache[1].read_text())

    assert sorted(u["userId"] for u in accounts["carewise"]["users"]) == sorted(USERS)
    assert [d["accountId"] for d in descriptors(accounts["accounts"])] == ALL_ACCOUNTS
    assert len(transactions["transactions"]) == 21


def test_cache_uses_the_fdx_layout(json_cache):
    """DASH-ADR-013: FDX envelope and field names (unverified), CareWise data in `carewise`."""
    accounts = cache_accounts(json_cache)
    first = accounts["accounts"][0]["depositAccount"]
    transaction = json.loads(json_cache[1].read_text())["transactions"][0]["depositTransaction"]

    assert first["accountId"] == "FSA001"
    assert first["accountNumberDisplay"] == "****4821"
    assert first["status"] == "OPEN"
    assert set(first["carewise"]) == {"userId", "planYears"}
    assert {"transactionId", "accountId", "postedTimestamp", "amount",
            "debitCreditMemo", "carewise"} <= set(transaction)
    assert not {"balance", "currentBalance", "availableBalance"} & set(first)  # ADR-003


def test_cache_stores_money_as_text_with_cents_and_dates_as_iso_text(json_cache):
    accounts = cache_accounts(json_cache)
    plan_year = accounts["accounts"][0]["depositAccount"]["carewise"]["planYears"][-1]

    assert plan_year["planYearId"] == "FSA001-2026"
    assert plan_year["totalAmount"] == "2000.00"
    assert plan_year["startDate"] == "2026-01-01"
    assert plan_year["budgets"][0]["alertThreshold"] == "75.00"
    assert all(isinstance(t["depositTransaction"]["amount"], str)
               for t in json.loads(json_cache[1].read_text())["transactions"])


def test_user_ids_are_opaque_not_names(json_cache):
    """DASH-ADR-009: "u" followed by 8 digits, never built from the person's name."""
    import re
    ids = [u["userId"] for u in cache_accounts(json_cache)["carewise"]["users"]]

    assert all(re.fullmatch(r"u\d{8}", i) for i in ids)
    assert not any(name in i for i in ids for name in ("maria", "jordan", "linda", "sam"))


def test_committed_data_files_match_the_database(database, json_cache, tmp_path):
    """data/*.json must be regenerated (scripts/sync_postgres_to_json.py) whenever
    sql/account.sql changes, or the API and the tests disagree."""
    export_accounts(database, tmp_path / "accounts.json")
    export_transactions(database, tmp_path / "transactions.json")

    assert cache_accounts(json_cache) == json.loads((tmp_path / "accounts.json").read_text())
    assert json.loads(json_cache[1].read_text()) == \
        json.loads((tmp_path / "transactions.json").read_text())


@pytest.mark.parametrize("account_id", ALL_ACCOUNTS)
def test_json_cache_returns_the_same_account_as_the_database(
        account_id, database, json_cache):
    from_db = PostgresFSARepository(database).find_account(account_id)
    from_json = JsonFSARepository(json_cache[0]).find_account(account_id)

    assert snapshot(from_json) == snapshot(from_db)


def test_grace_period_and_budgets_survive_the_round_trip(json_cache):
    repo = JsonFSARepository(json_cache[0])

    grace = repo.find_account("FSA002").find_plan_year("FSA002-2026").grace_period
    assert (grace.start_date, grace.end_date) == (date(2027, 1, 1), date(2027, 3, 31))
    assert grace.length_days() == 90
    assert repo.find_account("FSA002").find_plan_year("FSA002-2025").grace_period is None

    budgets = repo.find_account("FSA001").find_plan_year("FSA001-2026").budgets
    assert len(budgets) == 7
    assert {b.category.category_name for b in budgets} >= {"Dental", "Vision", "Other"}


@pytest.mark.parametrize("user_id", USERS + ["nobody", ""])
def test_each_test_user_sees_only_their_own_accounts(backend, user_id):
    found = backend[0].find_accounts_for_user(user_id)

    assert [a.account_id for a in found] == USER_ACCOUNTS.get(user_id, [])


USER_DETAILS = {
    "u00122344": ("Maria Santos", "maria", "maria@example.com"),
    "u98765252": ("Jordan Lee", "jordan", "jordan@example.com"),
    "u00456781": ("Linda Chen", "linda", "linda@example.com"),
    "u00789120": ("Sam Nguyen", "sam", "sam@example.com"),
}


@pytest.mark.parametrize("user_id", USERS)
def test_find_user_returns_all_user_information_and_their_accounts(backend, user_id):
    user = backend[0].find_user(user_id)

    assert (user.name, user.username, user.email) == USER_DETAILS[user_id]
    assert user.user_id == user_id
    assert [a.account_id for a in user.get_accounts()] == USER_ACCOUNTS[user_id]


@pytest.mark.parametrize("user_id", ["nobody", "", "U00122344", "maria"])
def test_find_user_returns_none_for_an_unknown_user(backend, user_id):
    assert backend[0].find_user(user_id) is None


@pytest.mark.parametrize("account_id", ["", "FSA999", "fsa001", " FSA001"])
def test_unknown_account_returns_none_from_every_source(backend, account_id):
    """Liskov contract (ADR-002): not found is None, never an exception."""
    assert backend[0].find_account(account_id) is None


def test_every_source_implements_the_repository_interfaces(backend):
    assert isinstance(backend[0], FSARepository)
    assert isinstance(backend[1], TransactionRepository)


@pytest.mark.parametrize(
    "start, end, category, expected_ids",
    [
        (date(2026, 1, 1), date(2026, 1, 1), None, ["T001"]),        # first day only
        (date(2025, 12, 31), date(2025, 12, 31), None, ["T009"]),    # last day of 2025
        (date(2026, 1, 1), date(2026, 12, 31), "c-dental", ["T001", "T002"]),
        (date(2026, 1, 1), date(2026, 12, 31), "c-vision", ["T003"]),
        (date(2026, 1, 1), date(2026, 12, 31), "c-nothing", []),
        (date(2026, 12, 31), date(2026, 1, 1), None, []),            # start after end
        (date(2030, 1, 1), date(2030, 12, 31), None, []),
    ],
)
def test_transaction_period_and_category_boundaries(
        backend, start, end, category, expected_ids):
    found = backend[1].find_for_period("FSA001", start, end, category)

    assert [t.transaction_id for t in found] == expected_ids


def test_transactions_of_one_account_never_include_another(backend):
    found = backend[1].find_for_period("FSA002", date(2020, 1, 1), date(2030, 1, 1))

    assert {t.account_id for t in found} == {"FSA002"}


def test_money_keeps_cents_through_database_and_json_cache(database, tmp_path):
    database.execute(
        "INSERT INTO transactions (transaction_id, account_id, category_id, amount, "
        "transaction_date, description) VALUES (%s, %s, %s, %s, %s, %s)",
        ("T900", "FSA004", "c-other", "19.99", "2026-02-02", "cents"))
    path = tmp_path / "transactions.json"
    export_transactions(database, path)

    from_db = PostgresTransactionRepository(database).find_for_period(
        "FSA004", date(2026, 1, 1), date(2026, 12, 31))
    from_json = JsonTransactionRepository(path).find_for_period(
        "FSA004", date(2026, 1, 1), date(2026, 12, 31))

    assert [t.amount for t in from_db] == [t.amount for t in from_json] == [Decimal("19.99")]


def test_json_cache_is_a_snapshot_until_exported_again(database, tmp_path):
    path = tmp_path / "accounts.json"
    export_accounts(database, path)
    database.execute("UPDATE fsa_accounts SET account_number = %s WHERE account_id = %s",
                     ("****0000", "FSA001"))

    assert JsonFSARepository(path).find_account("FSA001").account_number == "****4821"

    export_accounts(database, path)
    assert JsonFSARepository(path).find_account("FSA001").account_number == "****0000"


def test_json_file_is_read_once_and_kept_in_memory(tmp_path):
    """Section 11 (Performance): no re-read on every action."""
    path = tmp_path / "accounts.json"
    path.write_text((DATA_DIR / "accounts.json").read_text())
    repo = JsonFSARepository(path)
    assert repo.find_account("FSA001") is not None

    path.unlink()

    assert repo.find_account("FSA001") is not None
    assert [a.account_id for a in repo.find_accounts_for_user("u00122344")] == [
        "FSA001", "FSA002"]


def test_missing_cache_file_raises_file_not_found(tmp_path):
    repo = JsonFSARepository(tmp_path / "does_not_exist.json")

    with pytest.raises(FileNotFoundError):
        repo.find_account("FSA001")


@pytest.mark.parametrize("content", ["", "{not json", "[1, 2"])
def test_corrupt_cache_file_raises_value_error(tmp_path, content):
    path = tmp_path / "bad.json"
    path.write_text(content)

    with pytest.raises(ValueError):
        JsonFSARepository(path).find_account("FSA001")


def test_cache_with_no_accounts_behaves_as_empty(tmp_path):
    path = tmp_path / "empty.json"
    path.write_text(json.dumps({"accounts": [], "carewise": {"users": []}}))
    repo = JsonFSARepository(path)

    assert repo.find_account("FSA001") is None
    assert repo.find_accounts_for_user("u00122344") == []
    assert repo.find_user("u00122344") is None


def test_failed_export_leaves_previous_cache_intact(tmp_path, monkeypatch):
    """Section 11 (Reliability): a crash during save keeps the old file."""
    path = tmp_path / "accounts.json"
    write_json_atomically(path, {"accounts": []})
    before = path.read_text()

    def crash(*args, **kwargs):
        raise OSError("disk full")

    monkeypatch.setattr(json, "dump", crash)
    with pytest.raises(OSError):
        write_json_atomically(path, {"accounts": [1]})

    assert path.read_text() == before
    assert [p.name for p in tmp_path.iterdir()] == ["accounts.json"]


class BrokenConnection(DatabaseConnection):
    def __init__(self):
        self.connects = self.closes = 0

    def connect(self):
        self.connects += 1
        return self

    def close(self):
        self.closes += 1

    def fetch_all(self, sql, params=()):
        raise RuntimeError("connection lost")


def test_database_connection_is_closed_even_when_reading_fails():
    connection = BrokenConnection()

    with pytest.raises(RuntimeError):
        PostgresFSARepository(connection).find_account("FSA001")

    assert connection.closes == connection.connects == 1


def test_opened_closes_the_connection_after_success():
    connection = BrokenConnection()

    with opened(connection) as db:
        assert db is connection

    assert connection.closes == connection.connects == 1


# --- the FDX layout (DASH-ADR-013); field names are unverified -----------------

ACCOUNT_DOC = {
    "account_id": "A1", "account_number": "****1", "user_id": "u00000001",
    "account_status": "closed",
    "plan_years": [{"plan_year_id": "p", "year": 2026, "total_amount": "10.00",
                    "start_date": "2026-01-01", "end_date": "2026-12-31",
                    "grace_period": None, "budgets": []}],
}
TRANSACTION_DOC = {
    "transaction_id": "T", "account_id": "A1", "category_id": "c-dental",
    "amount": "19.99", "transaction_date": date(2026, 2, 2), "description": "x"}


def test_account_survives_the_fdx_round_trip():
    assert account_from_fdx(account_to_fdx(ACCOUNT_DOC)) == ACCOUNT_DOC


@pytest.mark.parametrize("ours, fdx", [("active", "OPEN"), ("closed", "CLOSED")])
def test_account_status_maps_to_fdx_status(ours, fdx):
    item = account_to_fdx({**ACCOUNT_DOC, "account_status": ours})

    assert item["depositAccount"]["status"] == fdx
    assert account_from_fdx(item)["account_status"] == ours


def test_unknown_fdx_status_is_rejected():
    item = account_to_fdx(ACCOUNT_DOC)
    item["depositAccount"]["status"] = "DORMANT"

    with pytest.raises(ValueError):
        account_from_fdx(item)


def test_account_is_read_from_any_descriptor_key():
    item = {"someOtherAccount": account_to_fdx(ACCOUNT_DOC)["depositAccount"]}

    assert account_from_fdx(item) == ACCOUNT_DOC


def test_transaction_survives_the_fdx_round_trip():
    back = transaction_from_fdx(transaction_to_fdx(TRANSACTION_DOC))

    assert as_date(back["transaction_date"]) == date(2026, 2, 2)
    assert {k: v for k, v in back.items() if k != "transaction_date"} == \
        {k: v for k, v in TRANSACTION_DOC.items() if k != "transaction_date"}


def test_fdx_transaction_amount_may_be_a_json_number():
    item = transaction_to_fdx(TRANSACTION_DOC)
    item["depositTransaction"]["amount"] = 19.99

    found = transactions_from_documents([transaction_from_fdx(item)])

    assert found[0].amount == Decimal("19.99")


def test_fdx_credit_transactions_are_not_supported_yet():
    item = transaction_to_fdx(TRANSACTION_DOC)
    item["depositTransaction"]["debitCreditMemo"] = "CREDIT"

    with pytest.raises(ValueError):
        transaction_from_fdx(item)


@pytest.mark.parametrize("value", ["2026-02-02", "2026-02-02T00:00:00Z",
                                   "2026-02-02T23:59:59+00:00", date(2026, 2, 2)])
def test_dates_are_read_from_dates_and_iso_timestamps(value):
    assert as_date(value) == date(2026, 2, 2)


def test_user_hands_out_a_copy_of_its_accounts():
    account = account_with([make_year(2026)], owner="u00000001")
    user = User("u00000001", "Pat Doe", "pat", "pat@example.com", [account])

    got = user.get_accounts()
    got.clear()

    assert user.get_accounts() == [account]
    assert (user.name, user.username, user.email) == ("Pat Doe", "pat", "pat@example.com")


# ===========================================================================
# 8. DashboardController: dashboard population, all dummy accounts (FR-01..05)
#    Each test runs on every backend (database and JSON cache).
# ===========================================================================

def expectation_ids():
    return [f"{acc}@{when}" for acc, when in EXPECTED]


@pytest.mark.parametrize("key", list(EXPECTED), ids=expectation_ids())
def test_dashboard_shows_expected_balance_notice_budgets_and_history(
        key, make_controller, view):
    """FR-01..FR-05 for every dummy account, against hand-written values."""
    account_id, as_of = key
    expected = EXPECTED[key]

    make_controller(as_of).open_dashboard(OWNER[account_id], account_id)

    notice = view.call("show_notification")[1]
    if expected["notice"] is None:
        assert notice is None
    else:
        assert notice.build_message() == expected["notice"]

    balance = view.call("show_balance")
    if expected["year"] is None:
        assert balance is None
        assert view.call("show_budgets") is None
    else:
        _, plan_year, spent, balance_type = balance
        assert plan_year.year == expected["year"]
        assert plan_year.total_amount == Decimal(expected["total"])
        assert spent == Decimal(expected["spent"])
        assert plan_year.calculate_remaining(spent) == Decimal(expected["remaining"])
        assert balance_type is BalanceType.REMAINING

        _, budgets, budget_spent = view.call("show_budgets")
        shown = [
            (b.category.category_name, str(int(b.budget_amount)),
             str(int(budget_spent[b.budget_id])),
             str(int(b.calculate_remaining(budget_spent[b.budget_id]))),
             b.is_threshold_reached(budget_spent[b.budget_id]),
             b.is_exceeded(budget_spent[b.budget_id]))
            for b in budgets
        ]
        assert shown == expected["budgets"]

    _, history, history_spent = view.call("show_history")
    assert [p.year for p in history] == expected["history"]
    assert set(history_spent) == {p.plan_year_id for p in history}
    assert len(history) <= 3


@pytest.mark.parametrize("key", list(EXPECTED), ids=expectation_ids())
def test_dashboard_renders_notice_balance_budgets_history_in_one_pass(
        key, make_controller, view):
    """
    Invariant I1: everything comes from one request, and the notification is
    handed to the view first so it sits above the balance. The notification
    slot is always filled (None when no notice applies).
    """
    account_id, as_of = key

    make_controller(as_of).open_dashboard(OWNER[account_id], account_id)

    expected_order = ["show_notification", "show_balance", "show_budgets", "show_history"]
    if EXPECTED[key]["year"] is None:
        expected_order = ["show_notification", "show_history"]
    assert view.names() == expected_order


@pytest.mark.parametrize("user_id", [u for u in USERS if USER_ACCOUNTS[u]])
def test_each_user_can_select_and_open_each_of_their_accounts(backend, view, user_id):
    """FR-01: pick an account from the user's list, then open its dashboard."""
    fsa_repo, tx_repo = backend
    controller = DashboardController(fsa_repo, SpendingService(tx_repo), view,
                                     today=lambda: TODAY)

    offered = [a.account_id for a in fsa_repo.find_accounts_for_user(user_id)]
    assert offered == USER_ACCOUNTS[user_id]

    for account_id in offered:
        view.calls.clear()
        controller.open_dashboard(user_id, account_id)
        assert view.call("show_history") is not None


def test_switching_accounts_shows_no_data_from_the_previous_account(make_controller, view):
    controller = make_controller(TODAY)
    controller.open_dashboard("u00122344", "FSA001")
    view.calls.clear()

    controller.open_dashboard("u98765252", "FSA003")

    _, plan_year, spent, _ = view.call("show_balance")
    _, history, history_spent = view.call("show_history")
    assert plan_year.plan_year_id == "FSA003-2026"
    assert spent == Decimal("1000")
    assert view.call("show_budgets")[1] == []
    assert all(p.plan_year_id.startswith("FSA003") for p in history)
    assert set(history_spent) == {p.plan_year_id for p in history}


def test_same_user_second_account_has_its_own_numbers(make_controller, view):
    """Maria's two accounts differ in total and spent."""
    controller = make_controller(TODAY)

    controller.open_dashboard("u00122344", "FSA001")
    first = (view.call("show_balance")[1].total_amount, view.call("show_balance")[2])
    view.calls.clear()
    controller.open_dashboard("u00122344", "FSA002")
    second = (view.call("show_balance")[1].total_amount, view.call("show_balance")[2])

    assert first == (Decimal("2000"), Decimal("829"))
    assert second == (Decimal("2500"), Decimal("1000"))


# --- deadline window, driven through the dashboard (FR-03) -----------------

@pytest.mark.assumption
@pytest.mark.parametrize(
    "as_of, expected",
    [
        (date(2026, 1, 1), None),                       # first day, 364 days out
        (date(2026, 9, 1), None),                       # 121 days
        (date(2026, 10, 1), None),                      # 91 days: just outside
        (date(2026, 10, 2), "$1,171 expires in 90 days. Deadline Dec 31, 2026."),
        (date(2026, 12, 30), "$1,171 expires in 1 day. Deadline Dec 31, 2026."),
        (date(2026, 12, 31), "$1,171 expires today. Deadline Dec 31, 2026."),
    ],
)
def test_dashboard_notice_window_for_account_without_grace(
        as_of, expected, make_controller, view):
    make_controller(as_of).open_dashboard("u00122344", "FSA001")

    notice = view.call("show_notification")[1]
    assert (notice and notice.build_message()) == expected
    assert view.call("show_balance") is not None


def test_after_the_last_plan_year_there_is_no_balance_and_no_notice(make_controller, view):
    """FSA001 has no 2027 plan year and no grace period."""
    make_controller(date(2027, 1, 1)).open_dashboard("u00122344", "FSA001")

    assert view.call("show_balance") is None
    assert view.call("show_notification")[1] is None
    assert [p.year for p in view.call("show_history")[1]] == [2026, 2025, 2024]


# --- grace period, driven through the dashboard (FR-04, requirement R4) ----

@pytest.mark.assumption
@pytest.mark.parametrize(
    "as_of, expected_notice, year_shown",
    [
        (date(2026, 12, 31), "$1,500 expires today. Deadline Dec 31, 2026.", 2026),
        (date(2027, 1, 1), "$1,500 expires in 89 days. Deadline Mar 31, 2027.", 2026),
        (date(2027, 1, 15), "$1,500 expires in 75 days. Deadline Mar 31, 2027.", 2026),
        (date(2027, 3, 31), "$1,500 expires today. Deadline Mar 31, 2027.", 2026),
        (date(2027, 4, 1), None, None),     # final deadline passed
    ],
)
def test_dashboard_grace_period_notice_and_final_deadline(
        as_of, expected_notice, year_shown, make_controller, view):
    make_controller(as_of).open_dashboard("u00122344", "FSA002")

    notice = view.call("show_notification")[1]
    assert (notice and notice.build_message()) == expected_notice
    balance = view.call("show_balance")
    assert (balance and balance[1].year) == year_shown


def test_dashboard_grace_notice_names_the_grace_end_date(make_controller, view):
    """Original R4 check: the grace-period deadline is shown to the user."""
    make_controller(GRACE_TODAY).open_dashboard("u00122344", "FSA002")

    assert "Mar 31, 2027" in view.call("show_notification")[1].build_message()


def test_no_current_plan_year_still_shows_history(make_controller, view):
    """Edge: after the final deadline there is no balance, but history remains."""
    make_controller(date(2027, 4, 1)).open_dashboard("u00122344", "FSA002")

    assert view.call("show_balance") is None
    assert [p.year for p in view.call("show_history")[1]] == [2026, 2025]


# --- selecting a year and a balance type (FR-01) ---------------------------

def test_selecting_an_earlier_plan_year_shows_that_years_numbers(make_controller, view):
    make_controller(TODAY).open_dashboard("u00122344", "FSA001", year=2025)

    _, plan_year, spent, _ = view.call("show_balance")
    assert plan_year.year == 2025
    assert (plan_year.total_amount, spent) == (Decimal("2000"), Decimal("1840"))
    assert plan_year.calculate_remaining(spent) == Decimal("160")
    assert view.call("show_budgets")[1] == []   # 2025 had no budgets


def test_selected_ended_year_has_no_deadline_notice(make_controller, view):
    """The notice is evaluated for the displayed year; 2025 ended long ago."""
    make_controller(TODAY).open_dashboard("u00122344", "FSA001", year=2025)

    assert view.call("show_notification")[1] is None


def test_selecting_the_current_year_equals_the_default(make_controller, view):
    controller = make_controller(TODAY)
    controller.open_dashboard("u00122344", "FSA001")
    default_names = view.names()
    view.calls.clear()

    controller.open_dashboard("u00122344", "FSA001", year=2026)

    assert view.names() == default_names
    assert view.call("show_balance")[1].year == 2026


def test_the_oldest_year_in_the_history_window_can_be_selected(make_controller, view):
    make_controller(TODAY).open_dashboard("u00122344", "FSA001", year=2023)

    assert view.call("show_balance")[1].year == 2023


@pytest.mark.parametrize("year", [0, 1999, 2021, 2027, 2099, -1])
def test_selecting_a_year_the_account_does_not_have_is_rejected(
        year, make_controller, view):
    with pytest.raises(PlanYearNotFoundError):
        make_controller(TODAY).open_dashboard("u00122344", "FSA001", year=year)

    assert view.calls == []


@pytest.mark.assumption
def test_selecting_a_year_older_than_the_three_year_history_is_rejected(
        make_controller, view):
    """FSA001 has data for 2022, but only 2025-2023 may be loaded (FR-02)."""
    with pytest.raises(PlanYearNotFoundError):
        make_controller(TODAY).open_dashboard("u00122344", "FSA001", year=2022)

    assert view.calls == []


@pytest.mark.parametrize("balance_type", list(BalanceType))
def test_balance_type_is_passed_to_the_view_unchanged(balance_type, make_controller, view):
    make_controller(TODAY).open_dashboard("u00122344", "FSA001", balance_type=balance_type)

    assert view.call("show_balance")[3] is balance_type


@pytest.mark.parametrize("bad", ["remaining", None, 0, "TOTAL"])
def test_invalid_balance_type_is_rejected_before_anything_is_shown(
        bad, make_controller, view):
    with pytest.raises(ValueError):
        make_controller(TODAY).open_dashboard("u00122344", "FSA001", balance_type=bad)

    assert view.calls == []


# --- balance edge cases ----------------------------------------------------

def test_fully_spent_account_shows_zero_remaining_and_no_notice(make_controller, view):
    make_controller(TODAY).open_dashboard("u98765252", "FSA003")

    _, plan_year, spent, _ = view.call("show_balance")
    assert plan_year.calculate_remaining(spent) == Decimal("0")
    assert view.call("show_notification")[1] is None


def test_overspent_account_shows_spent_above_total_and_zero_remaining(make_controller, view):
    make_controller(TODAY).open_dashboard("u00456781", "FSA005")

    _, plan_year, spent, _ = view.call("show_balance")
    assert spent == Decimal("850") > plan_year.total_amount
    assert plan_year.calculate_remaining(spent) == Decimal("0")
    assert view.call("show_notification")[1] is None


def test_new_account_without_transactions_shows_full_balance(make_controller, view):
    make_controller(TODAY).open_dashboard("u98765252", "FSA004")

    _, plan_year, spent, _ = view.call("show_balance")
    assert spent == Decimal("0")
    assert plan_year.calculate_remaining(spent) == Decimal("500")
    assert view.call("show_history")[1] == []


def test_closed_stale_account_with_only_an_old_plan_year(make_controller, view):
    make_controller(TODAY).open_dashboard("u00456781", "FSA006")

    assert view.call("show_balance") is None
    assert view.call("show_notification")[1] is None
    assert view.call("show_history")[2] == {"FSA006-2022": Decimal("100")}


def test_out_of_period_transactions_are_not_in_the_balance(make_controller, view):
    """FSA001 has 25 on 2025-12-31 and 35 on 2027-01-01 right beside 2026."""
    make_controller(TODAY).open_dashboard("u00122344", "FSA001")

    assert view.call("show_balance")[2] == Decimal("829")


def test_history_spent_amounts_match_each_year(make_controller, view):
    make_controller(TODAY).open_dashboard("u00122344", "FSA001")

    _, history, history_spent = view.call("show_history")
    assert {p.year: history_spent[p.plan_year_id] for p in history} == {
        2025: Decimal("1840"), 2024: Decimal("1975"), 2023: Decimal("1800")}


def test_five_year_account_loads_only_three_earlier_years(make_controller, view):
    """FSA001 holds 2022-2026 in the database; the dashboard gets 2025-2023."""
    make_controller(TODAY).open_dashboard("u00122344", "FSA001")

    history = view.call("show_history")[1]
    assert len(history) == 3
    assert 2022 not in [p.year for p in history]


# --- budgets on the dashboard (FR-05): display and alert flags only --------

def test_exceeded_budget_is_flagged_with_negative_remaining(make_controller, view):
    make_controller(TODAY).open_dashboard("u00456781", "FSA005")

    _, budgets, spent = view.call("show_budgets")
    (budget,) = budgets
    assert budget.is_exceeded(spent[budget.budget_id]) is True
    assert budget.calculate_remaining(spent[budget.budget_id]) == Decimal("-350")


def test_only_the_dental_budget_has_reached_its_threshold(make_controller, view):
    make_controller(TODAY).open_dashboard("u00122344", "FSA001")

    _, budgets, spent = view.call("show_budgets")
    reached = [b.category.category_name for b in budgets
               if b.is_threshold_reached(spent[b.budget_id])]
    assert reached == ["Dental"]
    assert not any(b.is_exceeded(spent[b.budget_id]) for b in budgets)


# --- the other controller entry points -------------------------------------

def test_view_deadline_notice_only_updates_the_notice(make_controller, view):
    make_controller(TODAY).view_deadline_notice("u00122344", "FSA001")

    assert view.names() == ["show_notification"]
    assert view.call("show_notification")[1].days_left == 76


def test_view_history_only_updates_the_history(make_controller, view):
    make_controller(TODAY).view_history("u00122344", "FSA001")

    assert view.names() == ["show_history"]
    assert [p.year for p in view.call("show_history")[1]] == [2025, 2024, 2023]


def test_view_balance_only_updates_the_balance(make_controller, view):
    make_controller(TODAY).view_balance(
        "u00122344", "FSA001", 2025, balance_type=BalanceType.SPENT)

    assert view.names() == ["show_balance"]
    assert view.call("show_balance")[2] == Decimal("1840")
    assert view.call("show_balance")[3] is BalanceType.SPENT


def test_view_budgets_only_updates_the_budgets(make_controller, view):
    make_controller(TODAY).view_budgets("u00122344", "FSA001")

    assert view.names() == ["show_budgets"]
    assert len(view.call("show_budgets")[1]) == 7


# ===========================================================================
# 9. Authorization and unknown ids (Security, Section 11)
# ===========================================================================

CROSS_OWNER_PAIRS = [(u, a) for u in USERS for a in ALL_ACCOUNTS if OWNER[a] != u]


@pytest.mark.parametrize("user_id, account_id", CROSS_OWNER_PAIRS)
def test_user_cannot_open_another_users_account(user_id, account_id, make_controller, view):
    with pytest.raises(PermissionError):
        make_controller(TODAY).open_dashboard(user_id, account_id)

    assert view.calls == []


@pytest.mark.parametrize("entry_point", ["view_deadline_notice", "view_history",
                                         "view_balance", "view_budgets"])
def test_every_entry_point_checks_ownership(entry_point, make_controller, view):
    with pytest.raises(PermissionError):
        getattr(make_controller(TODAY), entry_point)("u98765252", "FSA001")

    assert view.calls == []


@pytest.mark.parametrize("user_id", ["", "nobody", "U-MARIA"])
def test_unknown_or_blank_user_is_refused(user_id, make_controller, view):
    with pytest.raises(PermissionError):
        make_controller(TODAY).open_dashboard(user_id, "FSA001")

    assert view.calls == []


def test_user_without_accounts_cannot_open_any_dashboard(make_controller, view):
    controller = make_controller(TODAY)

    for account_id in ALL_ACCOUNTS:
        with pytest.raises(PermissionError):
            controller.open_dashboard("u00789120", account_id)

    assert view.calls == []


@pytest.mark.parametrize("account_id", ["", "FSA999", "fsa001"])
def test_unknown_account_is_reported_as_not_found(account_id, make_controller, view):
    with pytest.raises(AccountNotFoundError):
        make_controller(TODAY).open_dashboard("u00122344", account_id)

    assert view.calls == []


# ===========================================================================
# 10. White-box checks on collaboration and layering
# ===========================================================================

def build_fake_world(owner="u1", budgets=()):
    plan_year = make_year(2026, "2000")
    plan_year.budgets.extend(budgets)
    account = account_with([plan_year], owner=owner)

    class FakeFSARepository(FSARepository):
        def find_account(self, account_id):
            return account if account_id == "A1" else None

        def find_accounts_for_user(self, user_id):
            return [account] if user_id == owner else []

        def find_user(self, user_id):
            return User(owner, "Owner", "owner", "owner@example.com", [account]) \
                if user_id == owner else None

    transactions = FakeTransactionRepository([tx("500", date(2026, 3, 1))])
    view = RecordingDashboard()
    controller = DashboardController(
        FakeFSARepository(), SpendingService(transactions), view, today=lambda: TODAY)
    return controller, transactions, view


def test_controller_works_with_any_repository_implementation():
    """Dependency inversion: in-memory fakes are enough, no JSON or database."""
    controller, _, view = build_fake_world()

    controller.open_dashboard("u1", "A1")

    assert view.call("show_balance")[2] == Decimal("500")
    assert view.call("show_notification")[1].amount_remaining == Decimal("1500")


def test_spending_is_read_once_per_plan_year_per_request():
    """Section 11 (Performance): the same year is not fetched three times."""
    controller, transactions, _ = build_fake_world()

    controller.open_dashboard("u1", "A1")

    assert len(transactions.calls) == 1


def test_each_budget_adds_one_category_read():
    controller, transactions, _ = build_fake_world(
        budgets=[make_budget("c-dental"), make_budget("c-vision")])

    controller.open_dashboard("u1", "A1")

    assert [c[3] for c in transactions.calls] == [None, "c-dental", "c-vision"]


def test_no_transactions_are_read_for_an_unauthorized_user():
    controller, transactions, view = build_fake_world(owner="someone-else")

    with pytest.raises(PermissionError):
        controller.open_dashboard("u1", "A1")

    assert transactions.calls == []
    assert view.calls == []


def test_no_transactions_are_read_for_an_invalid_balance_type():
    controller, transactions, _ = build_fake_world()

    with pytest.raises(ValueError):
        controller.open_dashboard("u1", "A1", balance_type="total")

    assert transactions.calls == []


def test_notice_object_given_to_the_view_is_a_fresh_one_per_request():
    controller, _, view = build_fake_world()

    controller.open_dashboard("u1", "A1")
    controller.open_dashboard("u1", "A1")

    first, second = [c[1] for c in view.calls if c[0] == "show_notification"]
    assert first is not second


@pytest.mark.parametrize("module", [models_module, repositories_module, spending_module])
def test_domain_layer_imports_nothing_from_data_or_presentation(module):
    """Section 6.2: the domain must not depend on the other layers."""
    source = inspect.getsource(module)
    imported = set()
    for node in ast.walk(ast.parse(source)):
        if isinstance(node, ast.Import):
            imported.update(part for a in node.names for part in a.name.split("."))
        elif isinstance(node, ast.ImportFrom):
            imported.update((node.module or "").split("."))

    assert not imported & {"data", "presentation", "fastapi", "psycopg", "sqlite3", "json"}
    assert "SELECT " not in source   # no SQL outside the data layer


def test_money_in_the_domain_is_decimal_not_float():
    plan_year = make_year(2026, "2000")
    spent = plan_year.calculate_spent([tx("0.1", date(2026, 1, 2))])

    assert isinstance(spent, Decimal)
    assert isinstance(plan_year.calculate_remaining(spent), Decimal)


# ===========================================================================
# 11. CategoryBudget rules shown on the dashboard (FR-05, FR-08, FR-10; Rules 1-3)
# ===========================================================================

def budget_of(amount="400", threshold="75"):
    return CategoryBudget("b1", "a1", SpendingCategory("c1", "Dental"), Decimal(amount),
                          Decimal(threshold), date(2026, 1, 1), date(2026, 12, 31))


def budget_tx(tx_id="t1", account="a1", category="c1", when=date(2026, 3, 1), amount="100"):
    return Transaction(tx_id, account, category, Decimal(amount), when)


def test_budget_counts_only_matching_transactions():
    """Rule 3 / FR-08: same account, same category, inside the budget period."""
    ok = budget_tx("t1")
    wrong_category = budget_tx("t2", category="c2", amount="50")
    wrong_account = budget_tx("t3", account="a2", amount="50")
    outside_period = budget_tx("t4", when=date(2025, 3, 1), amount="50")

    assert budget_of().calculate_amount_spent(
        [ok, wrong_category, wrong_account, outside_period]) == Decimal("100")


@pytest.mark.parametrize("when, counts", [
    (date(2025, 12, 31), False), (date(2026, 1, 1), True),
    (date(2026, 12, 31), True), (date(2027, 1, 1), False)])
def test_budget_period_boundaries_are_inclusive(when, counts):
    assert budget_of().counts_toward(budget_tx(when=when)) is counts


@pytest.mark.parametrize("spent, reached, exceeded", [
    ("0", False, False), ("299.99", False, False), ("300", True, False),
    ("399.99", True, False), ("400", True, False), ("400.01", True, True)])
def test_threshold_and_exceeded_boundaries(spent, reached, exceeded):
    """75% of $400 is $300; exceeded only when spent is above the amount (FR-09, FR-10)."""
    b = budget_of()
    assert b.is_threshold_reached(Decimal(spent)) is reached
    assert b.is_exceeded(Decimal(spent)) is exceeded


def test_remaining_is_negative_when_exceeded():
    assert budget_of().calculate_remaining(Decimal("450")) == Decimal("-50")


@pytest.mark.parametrize("amount, threshold", [
    ("0", "75"), ("-1", "75"), ("400", "0"), ("400", "-5"), ("400", "100.01")])
def test_invalid_budget_values_are_rejected(amount, threshold):
    """Rules 1 and 2."""
    with pytest.raises(ValueError):
        budget_of(amount, threshold)


@pytest.mark.parametrize("amount, threshold", [("0.01", "0.01"), ("400", "100")])
def test_budget_value_boundaries_are_accepted(amount, threshold):
    assert budget_of(amount, threshold) is not None


def test_budget_must_not_end_before_it_starts():
    with pytest.raises(ValueError):
        CategoryBudget("b", "a", SpendingCategory("c", "Dental"), Decimal("1"), Decimal("50"),
                       date(2026, 12, 31), date(2026, 1, 1))

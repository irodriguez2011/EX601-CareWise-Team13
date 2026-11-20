"""Assignment 2 test suite: dashboard balance, history and deadline alert.

Scope is exactly the test design in Lim_a2.pdf (ids in the comments are the
PDF's ids). Everything runs on in-memory fakes: no JSON files, no PostgreSQL,
no UI. Expected values are written by hand from the PDF, never computed by the
code under test.

  Part 2  Behavior 1  balance, R1/I1       T1-T12  (B1-B15)
  Part 2  Alert tests alert,   R3/R4       T13-T20 (B16-B23)
  Part 2  Behavior 2  history, R2/I1/I2    T1-T11  (H-B1..H-B10), prefixed H
  Part 3  white box   DeadlineNotification.evaluate, paths 1-6 (+ path 7 infeasible)
"""
from datetime import date
from decimal import Decimal

import pytest

from carewise.domain.models import (
    AccountNotFoundError, DeadlineNotification, FSAAccount, GracePeriod, PlanYear,
    PlanYearNotFoundError,
)
from carewise.domain.repositories import FSARepository, TransactionRepository
from carewise.domain.spending_service import SpendingService
from carewise.presentation.dashboard_controller import DashboardController
from carewise.presentation.dashboard_view import DashboardViewModel

D = Decimal
GRACE = GracePeriod(date(2027, 1, 1), date(2027, 3, 31))


# ---------------------------------------------------------------------------
# In-memory fakes and helpers
# ---------------------------------------------------------------------------

class FakeAccounts(FSARepository):
    def __init__(self, *accounts):
        self.accounts = {a.account_id: a for a in accounts}

    def find_account(self, account_id):
        return self.accounts.get(account_id)

    def find_accounts_for_user(self, user_id):
        return [a for a in self.accounts.values() if a.user_id == user_id]

    def find_user(self, user_id):
        return None


class FakeTransactions(TransactionRepository):
    """rows: (account_id, amount, date). Filters like a real repository."""

    def __init__(self, rows=()):
        self.rows = list(rows)

    def find_for_period(self, account_id, start_date, end_date, category_id=None):
        from carewise.domain.models import Transaction
        return [Transaction(f"t{i}", a, "c-med", D(amt), when)
                for i, (a, amt, when) in enumerate(self.rows)
                if a == account_id and start_date <= when <= end_date]


class RecordingView:
    """Spy view: remembers what the controller handed to each show_* call."""

    def __init__(self):
        self.balance = self.history = self.notice = self.grace = None
        self.order = []

    def show_notification(self, notice):
        self.notice = notice
        self.order.append("notification")

    def show_balance(self, plan_year, amount_spent, balance_type):
        self.balance = (plan_year, amount_spent)
        self.order.append("balance")

    def show_grace_balance(self, plan_year, amount_spent):
        self.grace = (plan_year, amount_spent)
        self.order.append("grace_balance")

    def show_budgets(self, budgets, amounts_spent):
        pass

    def show_transactions(self, plan_year, transactions):
        pass

    def show_history(self, plan_years, amounts_spent):
        self.history = (plan_years, amounts_spent)
        self.order.append("history")


def year(y, total, grace=None):
    return PlanYear(f"py{y}", y, D(total), date(y, 1, 1), date(y, 12, 31), grace_period=grace)


def account(account_id, plan_years, user="uid001"):
    return FSAAccount(account_id, "N-" + account_id, user, "open", plan_years)


def dashboard(today, accounts, spending=()):
    """Return (controller, view) with a fixed 'today'."""
    view = RecordingView()
    controller = DashboardController(
        FakeAccounts(*accounts), SpendingService(FakeTransactions(spending)), view,
        today=lambda: today)
    return controller, view


def balance_of(view):
    """(year, total, spent, remaining) from the last show_balance call."""
    plan_year, spent = view.balance
    return (plan_year.year, plan_year.total_amount, spent, plan_year.calculate_remaining(spent))


TODAY = date(2026, 10, 16)
ACC1 = lambda: account("acc-1", [year(2026, "7500")])  # noqa: E731


# ===========================================================================
# Behavior 1: balance (R1, I1)
# ===========================================================================

def test_T1_partial_spend_shows_total_spent_remaining():  # P1
    ctrl, view = dashboard(TODAY, [ACC1()], [("acc-1", "829.00", date(2026, 3, 1))])
    ctrl.open_dashboard("uid001", "acc-1")
    assert balance_of(view) == (2026, D("7500.00"), D("829.00"), D("6671.00"))


def test_T2_no_transactions_spent_zero_remaining_equals_total():  # P2, B2
    ctrl, view = dashboard(TODAY, [ACC1()])
    ctrl.open_dashboard("uid001", "acc-1")
    assert balance_of(view) == (2026, D("7500.00"), D("0.00"), D("7500.00"))


def test_T3_two_accounts_are_never_mixed():  # P3
    a1 = account("acc-1", [year(2026, "7500")])
    a2 = account("acc-2", [year(2026, "5000")])
    spending = [("acc-1", "100.00", date(2026, 2, 1)), ("acc-2", "700.00", date(2026, 2, 1))]
    ctrl, view = dashboard(TODAY, [a1, a2], spending)

    ctrl.open_dashboard("uid001", "acc-1")
    assert balance_of(view) == (2026, D("7500.00"), D("100.00"), D("7400.00"))
    ctrl.open_dashboard("uid001", "acc-2")
    assert balance_of(view) == (2026, D("5000.00"), D("700.00"), D("4300.00"))


def test_T4_unknown_account_is_rejected_and_nothing_is_shown():  # P4
    ctrl, view = dashboard(TODAY, [ACC1()])
    with pytest.raises(AccountNotFoundError):
        ctrl.open_dashboard("uid001", "acc-999")
    assert view.balance is None and view.order == []


def test_T5_unknown_user_is_rejected_and_nothing_is_shown():  # P5
    ctrl, view = dashboard(TODAY, [ACC1()])
    with pytest.raises(PermissionError):
        ctrl.open_dashboard("uid999", "acc-1")
    assert view.balance is None and view.order == []


@pytest.mark.parametrize("rows, spent, remaining", [  # T6 = B1, gap G2 closed by DASH-ADR-016
    ([("acc-1", "-0.01", date(2026, 3, 1))], "0.00", "7500.00"),        # refund alone: not below 0
    ([("acc-1", "100.00", date(2026, 3, 1)), ("acc-1", "-30.00", date(2026, 3, 9))],
     "70.00", "7430.00"),                                                # refund reduces spent
])
def test_T6_refund_reduces_spent_never_below_zero(rows, spent, remaining):
    ctrl, view = dashboard(TODAY, [ACC1()], rows)
    ctrl.open_dashboard("uid001", "acc-1")
    assert balance_of(view) == (2026, D("7500.00"), D(spent), D(remaining))


@pytest.mark.parametrize("spent, remaining", [  # T7, T8, T9 = B3, B4, B5
    ("0.01", "7499.99"),
    ("7499.99", "0.01"),
    ("7500.00", "0.00"),
])
def test_T7_T8_T9_spent_boundaries(spent, remaining):
    ctrl, view = dashboard(TODAY, [ACC1()], [("acc-1", spent, date(2026, 3, 1))])
    ctrl.open_dashboard("uid001", "acc-1")
    assert balance_of(view) == (2026, D("7500.00"), D(spent), D(remaining))


@pytest.mark.parametrize("spent, notices", [  # T9 = B5 (at total), T10 = B6: gap G1, DASH-ADR-016
    ("7500.00", []),
    ("7500.01", ["You have spent over $0.01 of the 2026 allowable FSA total. "
                 "Please check your account."]),
])
def test_T10_spent_above_maximum_shows_zero_left_and_a_notice(spent, notices):
    acc = ACC1()
    ctrl = DashboardController(FakeAccounts(acc), SpendingService(FakeTransactions(
        [("acc-1", spent, date(2026, 3, 1))])), view := DashboardViewModel(), today=lambda: TODAY)
    ctrl.open_dashboard("uid001", "acc-1")
    data = view.to_dict()
    assert data["balance"] == {"total": 7500.0, "spent": float(spent), "remaining": 0.0}
    assert data["over_limit_notices"] == notices


@pytest.mark.parametrize("when, counted", [  # T11 = B7..B12
    (date(2025, 12, 31), False),
    (date(2026, 1, 1), True),
    (date(2026, 1, 2), True),
    (date(2026, 12, 30), True),
    (date(2026, 12, 31), True),
    (date(2027, 1, 1), False),
])
def test_T11_transaction_date_boundaries_of_plan_year(when, counted):
    ctrl, view = dashboard(TODAY, [ACC1()], [("acc-1", "100.00", when)])
    ctrl.open_dashboard("uid001", "acc-1")
    assert balance_of(view)[2] == (D("100.00") if counted else D("0.00"))


@pytest.mark.parametrize("today, shown", [  # T12 = B13, B14, B15
    (date(2025, 12, 31), 2025),
    (date(2026, 1, 1), 2026),
    (date(2026, 1, 2), 2026),
])
def test_T12_plan_year_shown_around_year_switch(today, shown):
    acc = account("acc-1", [year(2025, "3300"), year(2026, "7500")])
    ctrl, view = dashboard(today, [acc])
    ctrl.open_dashboard("uid001", "acc-1")
    assert view.balance[0].year == shown


def test_I1_notification_is_shown_above_balance_in_one_pass():
    """I1: everything is on one page; the alert comes before the balance."""
    ctrl, view = dashboard(TODAY, [ACC1()])
    ctrl.open_dashboard("uid001", "acc-1")
    assert view.order == ["notification", "balance", "history"]


# ===========================================================================
# Alert message (R3, R4): T13-T20.  Plan year ends 2026-12-31, remaining 500.
# ===========================================================================

def alert_for(today, grace=None):
    """Open the dashboard with $500 remaining (7000 spent of 7500)."""
    acc = account("acc-1", [year(2026, "7500", grace)])
    ctrl, view = dashboard(today, [acc], [("acc-1", "7000.00", date(2026, 3, 1))])
    ctrl.open_dashboard("uid001", "acc-1")
    return view.notice


@pytest.mark.parametrize("today, expected", [  # T13-T17 = B16-B20, no grace period
    (date(2026, 10, 1), None),                                              # 91 days left
    (date(2026, 10, 2), "$500 will expire in 90 days on Dec 31, 2026."),
    (date(2026, 10, 3), "$500 will expire in 89 days on Dec 31, 2026."),
    (date(2026, 12, 31), "$500 will expire today on Dec 31, 2026."),     # 0 days left
    (date(2027, 1, 1), None),                                               # deadline passed
])
def test_T13_to_T17_alert_window_without_grace(today, expected):
    notice = alert_for(today)
    assert (notice.build_message() if notice else None) == expected


@pytest.mark.parametrize("today, expected", [  # T18-T20 = B21-B23, grace 2027-01-01..03-31
    (date(2027, 3, 30), "$500 will expire on Mar 31, 2027 after 1 day grace period ends."),
    (date(2027, 3, 31), "$500 will expire today on Mar 31, 2027 when the grace period ends."),
    (date(2027, 4, 1), None),
])
def test_T18_to_T20_alert_window_with_grace(today, expected):
    # Evaluated on the 2026 plan year directly: through the controller the 2027 year (or an
    # error) takes over once the plan year has ended (defects D1/D4 in the PDF).
    py = year(2026, "7500", GRACE)
    n = DeadlineNotification()
    applies = n.evaluate(py, D("500"), today)
    assert applies == (expected is not None)
    assert (n.build_message() if applies else None) == expected


# ===========================================================================
# Behavior 2: history (R2, I1, I2): the PDF's second T1-T11 list
# ===========================================================================

def history_account(spent_by_year):
    """Plan years 2026 (current) plus the earlier years in spent_by_year."""
    totals = {2022: "2850", 2023: "3050", 2024: "3200", 2025: "3300"}
    plan_years = [year(2026, "7500")] + [year(y, totals[y]) for y in spent_by_year]
    spending = [("acc-1", amt, date(y, 6, 1)) for y, amt in spent_by_year.items()]
    return account("acc-1", plan_years), spending


def history_rows(spent_by_year, today=TODAY):
    acc, spending = history_account(spent_by_year)
    ctrl, view = dashboard(today, [acc], spending)
    ctrl.open_dashboard("uid001", "acc-1")
    plan_years, spent = view.history
    return [(p.year, p.total_amount, spent[p.plan_year_id],
             p.calculate_remaining(spent[p.plan_year_id])) for p in plan_years]


def test_H_T1_three_years_one_row_each_newest_first():  # H-P1
    rows = history_rows({2025: "2840.00", 2024: "3175.00", 2023: "2900.00"})
    assert rows == [(2025, D("3300"), D("2840.00"), D("460.00")),
                    (2024, D("3200"), D("3175.00"), D("25.00")),
                    (2023, D("3050"), D("2900.00"), D("150.00"))]


@pytest.mark.parametrize("spent, remaining", [("3299.99", "0.01"), ("3300.00", "0.00")])
def test_H_T2_H_T3_spent_just_below_and_at_yearly_maximum(spent, remaining):  # H-B2/B5, H-B1
    assert history_rows({2025: spent}) == [(2025, D("3300"), D(spent), D(remaining))]


def test_H_T4_spent_above_yearly_maximum_shows_zero_left():  # H-B3, gap G1 (DASH-ADR-016)
    assert history_rows({2025: "3300.01"}) == [(2025, D("3300"), D("3300.01"), D("0.00"))]
    acc, spending = history_account({2025: "3300.01"})
    ctrl = DashboardController(FakeAccounts(acc), SpendingService(FakeTransactions(spending)),
                               view := DashboardViewModel(), today=lambda: TODAY)
    ctrl.open_dashboard("uid001", "acc-1")
    assert [(h["year"], h["over_limit"]) for h in view.to_dict()["history"]] == [(2025, True)]
    # selecting that year shows the notice for it
    ctrl.open_dashboard("uid001", "acc-1", 2025)
    assert view.to_dict()["over_limit_notices"][-1] == (
        "You have spent over $0.01 of the 2025 allowable FSA total. Please check your account.")


def test_H_T5_no_earlier_year_gives_empty_history_without_error():  # H-P3, H-B4
    assert history_rows({}) == []


def test_H_T6_two_earlier_years_two_rows():  # H-B6
    assert [r[0] for r in history_rows({2025: "1", 2024: "1"})] == [2025, 2024]


def test_H_T7_three_earlier_years_three_rows():  # H-B7
    assert [r[0] for r in history_rows({2025: "1", 2024: "1", 2023: "1"})] == [2025, 2024, 2023]


def test_H_T8_four_earlier_years_only_three_most_recent_shown():  # H-P2, H-B8, I2, assumption A1
    rows = history_rows({2025: "2840.00", 2024: "3175.00", 2023: "2900.00", 2022: "2700.00"})
    assert rows == [(2025, D("3300"), D("2840.00"), D("460.00")),
                    (2024, D("3200"), D("3175.00"), D("25.00")),
                    (2023, D("3050"), D("2900.00"), D("150.00"))]
    assert 2022 not in [r[0] for r in rows]


@pytest.mark.parametrize("today, in_history", [  # H-T9 = H-B9, H-B10
    (date(2026, 12, 31), False),
    (date(2027, 1, 1), True),
])
def test_H_T9_plan_year_moves_to_history_the_day_after_it_ends(today, in_history):
    acc = account("acc-1", [year(2026, "7500")])
    ctrl, view = dashboard(today, [acc])
    ctrl.open_dashboard("uid001", "acc-1")
    assert (2026 in [p.year for p in view.history[0]]) is in_history


def test_H_T10_selecting_an_earlier_year_shows_that_years_numbers():  # H-P4
    acc, spending = history_account({2025: "2840.00", 2024: "3175.00", 2023: "2900.00"})
    ctrl, view = dashboard(TODAY, [acc], spending)
    ctrl.view_balance("uid001", "acc-1", year=2025)
    assert balance_of(view) == (2025, D("3300"), D("2840.00"), D("460.00"))


def test_H_T11_selecting_a_year_the_account_does_not_have_is_rejected():  # H-P5
    acc, spending = history_account({2025: "2840.00"})
    ctrl, view = dashboard(TODAY, [acc], spending)
    with pytest.raises(PlanYearNotFoundError):
        ctrl.view_balance("uid001", "acc-1", year=2019)
    assert view.balance is None


# ===========================================================================
# Part 3: white box, DeadlineNotification.evaluate(plan_year, remaining, as_of)
# N=12, E=17, C(G)=7. One test per feasible path; each asserts the return value
# AND the resulting state (deadline, days_left, remaining).
# ===========================================================================

def run(as_of, remaining, grace=None):
    py = PlanYear("py", 2026, D("7500"), date(2026, 1, 1), date(2026, 12, 31), grace_period=grace)
    n = DeadlineNotification()
    return n.evaluate(py, D(remaining), as_of), n


def test_path1_no_grace_inside_window():
    # N1-N2-N6-N7-N8-N9-N10-N12
    r, n = run(date(2026, 10, 16), "500")
    assert r is True
    assert (n.deadline, n.days_left, n.amount_remaining) == (date(2026, 12, 31), 76, D("500"))


def test_path2_grace_configured_nothing_remaining():
    # N1-N2-N3-N6-N7-N11-N12
    r, n = run(date(2026, 10, 16), "0", GRACE)
    assert r is False
    assert (n.deadline, n.days_left, n.amount_remaining) == (date(2026, 12, 31), 76, D("0"))


def test_path3_grace_over():
    # N1-N2-N3-N4-N6-N7-N8-N11-N12
    r, n = run(date(2027, 4, 1), "300", GRACE)
    assert r is False
    assert (n.deadline, n.days_left) == (date(2026, 12, 31), -91)


def test_path4_active_grace_uses_grace_end_as_deadline():
    # N1-N2-N3-N4-N5-N6-N7-N8-N9-N10-N12
    r, n = run(date(2027, 1, 15), "400", GRACE)
    assert r is True
    assert (n.deadline, n.days_left, n.amount_remaining) == (date(2027, 3, 31), 75, D("400"))


def test_path5_deadline_outside_90_day_window():
    # N1-N2-N6-N7-N8-N9-N11-N12
    r, n = run(date(2026, 9, 1), "500")
    assert r is False
    assert (n.deadline, n.days_left) == (date(2026, 12, 31), 121)


def test_path6_no_grace_deadline_passed():
    # N1-N2-N6-N7-N8-N11-N12
    r, n = run(date(2027, 1, 10), "500")
    assert r is False
    assert (n.deadline, n.days_left) == (date(2026, 12, 31), -10)


# Path 7 (N1-N2-N3-N6-N7-N8-N11-N12) is infeasible: reaching N6 from the false side of N3
# means as_of <= end_date, so days_left >= 0 and N8 (days_left >= 0) can never be false.
# C(G) = 7 counts it as an independent path, but no input can execute it.


# ===========================================================================
# D1 fix, rules G3/G4: a year stays on the dashboard until its grace period ends
# ===========================================================================

def grace_world(today, spent_2026="7000.00"):
    acc = account("acc-1", [year(2026, "7500", GRACE), year(2027, "7500")])
    ctrl, view = dashboard(today, [acc], [("acc-1", spent_2026, date(2026, 3, 1)),
                                          ("acc-1", "100.00", date(2027, 2, 1))])
    ctrl.open_dashboard("uid001", "acc-1")
    return ctrl, view


@pytest.mark.parametrize("today, expected", [
    (date(2027, 1, 15), "$500 will expire on Mar 31, 2027 after 75 days grace period ends."),
    (date(2027, 3, 30), "$500 will expire on Mar 31, 2027 after 1 day grace period ends."),
    (date(2027, 3, 31), "$500 will expire today on Mar 31, 2027 when the grace period ends."),
])
def test_D1_grace_notice_is_shown_when_next_plan_year_exists(today, expected):
    _, view = grace_world(today)
    assert view.notice.build_message() == expected


def test_G4_both_balances_shown_during_overlap():
    _, view = grace_world(date(2027, 1, 15))
    assert balance_of(view) == (2027, D("7500"), D("100.00"), D("7400.00"))
    grace_year, grace_spent = view.grace
    assert (grace_year.year, grace_year.total_amount, grace_spent,
            grace_year.calculate_remaining(grace_spent)) == (2026, D("7500"), D("7000.00"), D("500.00"))
    assert view.order == ["notification", "balance", "grace_balance", "history"]


def test_G3_year_in_grace_is_not_in_history_until_grace_ends():
    for today, in_history in [(date(2027, 1, 15), False), (date(2027, 3, 31), False),
                              (date(2027, 4, 1), True)]:
        _, view = grace_world(today)
        assert (2026 in [p.year for p in view.history[0]]) is in_history, today


def test_G4_after_grace_ends_only_current_year_and_no_alert():
    _, view = grace_world(date(2027, 4, 1))
    assert view.grace is None and view.notice is None
    assert balance_of(view)[0] == 2027


def test_G4_grace_year_with_nothing_left_shows_balance_but_no_alert():
    _, view = grace_world(date(2027, 1, 15), spent_2026="7500.00")
    assert view.grace[1] == D("7500.00") and view.notice is None


def test_G4_grace_year_can_be_selected_during_grace():
    ctrl, view = grace_world(date(2027, 1, 15))
    ctrl.view_balance("uid001", "acc-1", year=2026)
    assert balance_of(view) == (2026, D("7500"), D("7000.00"), D("500.00"))


def test_G4_deadline_notice_only_call_keeps_the_grace_alert():
    ctrl, view = grace_world(date(2027, 1, 15))
    view.notice = None
    ctrl.view_deadline_notice("uid001", "acc-1")
    assert view.notice.build_message() == "$500 will expire on Mar 31, 2027 after 75 days grace period ends."

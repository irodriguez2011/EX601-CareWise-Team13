"""Hand-written expected results for the dummy data in sql/account.sql.

These numbers are written out by hand, not computed by the application code,
so a wrong calculation cannot make a test pass by agreeing with itself.
"""
from datetime import date

TODAY = date(2026, 10, 16)         # day of the standard scenarios
GRACE_TODAY = date(2027, 1, 15)    # day of the grace-period scenario

USERS = ["u00122344", "u98765252", "u00456781", "u00789120"]

USER_ACCOUNTS = {
    "u00122344": ["FSA001", "FSA002"],
    "u98765252": ["FSA003", "FSA004"],
    "u00456781": ["FSA005", "FSA006"],
    "u00789120": [],
}
ALL_ACCOUNTS = [a for accounts in USER_ACCOUNTS.values() for a in accounts]
OWNER = {a: u for u, accounts in USER_ACCOUNTS.items() for a in accounts}

# (category, amount, spent, remaining, threshold_reached, exceeded)
FSA001_BUDGETS = [
    ("Dental", "400", "300", "100", True, False),      # 300 = 75% of 400: reached
    ("Medical devices", "200", "100", "100", False, False),
    ("First aid", "100", "49", "51", False, False),
    ("Mental health", "300", "80", "220", False, False),
    ("Other", "100", "30", "70", False, False),
    ("Prescriptions", "300", "120", "180", False, False),
    ("Vision", "250", "150", "100", False, False),
]

# key: (account_id, as_of)
EXPECTED = {
    ("FSA001", TODAY): dict(
        year=2026, total="2000", spent="829", remaining="1171",
        notice="$1,171 expires in 76 days. Deadline Dec 31, 2026.",
        history=[2025, 2024, 2023], budgets=FSA001_BUDGETS),
    ("FSA002", GRACE_TODAY): dict(
        year=2026, total="2500", spent="1000", remaining="1500",
        notice="$1,500 expires in 75 days. Deadline Mar 31, 2027.",
        history=[2025], budgets=[]),
    ("FSA003", TODAY): dict(
        year=2026, total="1000", spent="1000", remaining="0",
        notice=None, history=[2025], budgets=[]),
    ("FSA004", TODAY): dict(
        year=2026, total="500", spent="0", remaining="500",
        notice="$500 expires in 76 days. Deadline Dec 31, 2026.",
        history=[], budgets=[]),
    ("FSA005", TODAY): dict(
        year=2026, total="800", spent="850", remaining="0",
        notice=None, history=[],
        budgets=[("Dental", "500", "850", "-350", True, True)]),
    ("FSA006", TODAY): dict(
        year=None, total=None, spent=None, remaining=None,
        notice=None, history=[2022], budgets=None),
}

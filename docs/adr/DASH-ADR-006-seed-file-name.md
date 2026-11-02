# DASH-ADR-006: Seed file stays `sql/account.sql`

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-01 |
| Decided by | The user, with Claude Code |
| Type | Decision |
| Reason given by the user | No |

## Original (Checkpoint 1)
Checkpoint 1 does not name the dummy-data file. The README, `conftest.py`, the sync script and the test docstrings referred to `sql/seed.sql`, which did not exist; the file in the folder was `sql/account.sql`.

## New
Keep the name `account.sql` and update every reference to it.

## Context: the user's reason
Not stated by the user.

## Consequences (an assessment, not the user's words)
**Benefits**
- No file rename; references now point at a file that exists.

**Costs**
- The name says "account" but the file holds users, categories, accounts, plan years, budgets and transactions.

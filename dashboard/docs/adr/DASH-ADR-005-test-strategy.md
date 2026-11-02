# DASH-ADR-005: Tests run on the JSON cache and fakes by default; PostgreSQL tests need a DSN

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-01 |
| Decided by | The user, with Claude Code |
| Type | Decision |
| Reason given by the user | No |

## Original (Checkpoint 1)
Checkpoint 1 Section 10 chooses Pytest. The earlier suite ran every controller test on an in-memory SQLite copy and on its JSON export.

## New
`pytest` runs on the committed `data/*.json` and in-memory fakes with no server. With `CAREWISE_TEST_DSN` set, every controller test also runs on PostgreSQL, and `test_schema.py` and the database-to-JSON tests run in a throwaway schema per test. Without the DSN those tests are skipped.

## Context: the user's reason
Not stated by the user.

## Consequences (an assessment, not the user's words)
**Benefits**
- Anyone can run the main suite without installing PostgreSQL.
- The full PostgreSQL suite is one environment variable away.

**Costs**
- A plain `pytest` skips about 30 PostgreSQL tests, so a green default run does not prove the SQL.
- The committed JSON is only checked against the database when the DSN is set.

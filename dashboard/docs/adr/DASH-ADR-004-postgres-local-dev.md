# DASH-ADR-004: PostgreSQL for local development; remove the SQLite stand-in

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-01 |
| Decided by | The user, with Claude Code |
| Type | Removed |
| Reason given by the user | Yes |

## Original (Checkpoint 1)
Checkpoint 1 names `PostgresFSARepository`, `DatabaseConnection` and a cached JSON copy (Sections 6.2 and 10). It never mentions SQLite. The earlier code added `OfflineDatabase`, an in-memory SQLite copy of the schema, so tests and the sync script ran without a server.

## New
Delete `OfflineDatabase` and the `--offline` option of the sync script. Local development and the sync script use PostgreSQL. `psycopg[binary]` moves into `requirements.txt` and `requirements-postgres.txt` is deleted.

## Context: the user's reason
"keep Postgres and stick to this for local dev to keep parity with Prod"

## Consequences (an assessment, not the user's words)
**Benefits**
- Local development uses the same database engine as production.
- The SQL no longer has to work on two databases.

**Costs**
- Running the database-to-JSON sync or the Postgres tests needs a PostgreSQL server.
- Tests that used SQLite needed rework (see DASH-ADR-005).

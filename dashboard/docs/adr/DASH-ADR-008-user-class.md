# DASH-ADR-008: Add a `User` class with all user information

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-01 |
| Decided by | The user, with Claude Code |
| Type | Added |
| Reason given by the user | Yes |

## Original (Checkpoint 1)
Checkpoint 1's domain model has a `User` (name, UserID, username, email) with `get_accounts()`. The earlier code had a `users` table and a JSON export of it, but no `User` class; a user was only a string id on `FSAAccount`.

## New
`User(user_id, name, username, email, accounts)` with `get_accounts()`, plus `FSARepository.find_user(user_id)` (JSON and PostgreSQL). `/api/accounts` reads accounts through the user. An unknown user still returns an empty list.

## Context: the user's reason
"A User class that include all user information."

## Consequences (an assessment, not the user's words)
**Benefits**
- Code matches the domain model; the `users` table is now used.
- The user's name and email are available to the dashboard later.

**Costs**
- `find_user` is not in the PDF's repository signatures and should be added there.
- `User.get_accounts()` returns what the repository loaded; the entity does not load accounts itself.

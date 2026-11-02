# DASH-ADR-009: User ids are `u` plus 8 digits, never a name

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-01 |
| Decided by | The user, with Claude Code |
| Type | Changed |
| Reason given by the user | Yes |

## Original (Checkpoint 1)
Checkpoint 1 Section 6.3 says ids are `str` and asks the team to confirm; it gives no format. The dummy data used `u-maria`, `u-jordan`, `u-linda`, `u-sam`.

## New
`u00122344` (Maria), `u98765252` (Jordan), `u00456781` (Linda), `u00789120` (Sam), in `account.sql`, the regenerated JSON, the tests and the README. Account, plan year, budget, transaction and category ids are unchanged. The format is not enforced by the domain classes; a test checks that the dummy ids match it.

## Context: the user's reason
"i do not want u-maria, it should be alphanumeric like u00122344, u98765252 not the person name."

## Consequences (an assessment, not the user's words)
**Benefits**
- Ids do not reveal or depend on a person's name.

**Costs**
- Linda's and Sam's ids were made up by Claude Code (Maria's and Jordan's are the user's examples).
- Nothing rejects a user id that does not match the format.

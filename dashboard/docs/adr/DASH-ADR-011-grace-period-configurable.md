# DASH-ADR-011: Grace period stays configurable (any dates)

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-01 |
| Decided by | The user, with Claude Code |
| Type | Decision |
| Reason given by the user | No |

## Original (Checkpoint 1)
The domain model lists `lengthDays (90)`. The Checkpoint 1 risk table says the model should accept configurable dates "from inception" even though the UI shows 90 days.

## New
`GracePeriod` accepts any start and end date; `length_days()` is calculated and not required to equal 90. The 90 days appears only in the dummy data and in the 90-day notice window.

## Context: the user's reason
Not stated by the user.

## Consequences (an assessment, not the user's words)
**Benefits**
- Plans with a different grace length need no code change.

**Costs**
- Nothing rejects a grace period that is not 90 days.

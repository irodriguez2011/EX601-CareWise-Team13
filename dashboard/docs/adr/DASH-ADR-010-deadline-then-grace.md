# DASH-ADR-010: Deadline: annual deadline first, grace period end only after it passes

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-01 |
| Decided by | The user, with Claude Code |
| Type | Decision |
| Reason given by the user | Yes |

## Original (Checkpoint 1)
FR-04: the notice keeps showing during an approved 90-day grace period, using the grace period end as the deadline, and stops after the final deadline. It does not say which deadline applies in the 90 days before the plan year ends when a grace period exists.

## New
While the plan year is still running, the notice uses the plan year's end date. After it ends, if the plan year has an approved grace period that is active, the notice uses the grace period's end date. After the grace period ends there is no notice. This is how `DeadlineNotification.evaluate` already behaved; no code changed.

## Context: the user's reason
"FIRST use annual deadline, only use grace period deadline after annual deadline ended and it is eligible."

## Consequences (an assessment, not the user's words)
**Benefits**
- Warns before the annual deadline even when a grace period exists.

**Costs**
- Funds that can still be used in the grace period are described as expiring on the annual date until that date passes.

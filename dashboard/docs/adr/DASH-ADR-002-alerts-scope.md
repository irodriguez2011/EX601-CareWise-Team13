# DASH-ADR-002: Alerts scope: deadline notice plus read-only budget alert flags

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-01 |
| Decided by | The user, with Claude Code |
| Type | Decision |
| Reason given by the user | Yes |

## Original (Checkpoint 1)
Checkpoint 1 puts two kinds of alert near the dashboard: the expiry-based `DeadlineNotification` (derived, FR-03 and FR-04) and the threshold-based `BudgetAlert` (stored, FR-09, Nathan's slice). The dashboard lists each budget with its alert status (FR-05, FR-10). Checkpoint 1 also records an open issue: evaluating on every dashboard load could create duplicate stored alerts.

## New
Keep the deadline notice and the read-only `threshold_reached` and `exceeded` flags on each dashboard budget. Do not create, store or acknowledge alerts.

## Context: the user's reason
"We only want features generated for dashboard and alerts."

## Consequences (an assessment, not the user's words)
**Benefits**
- No duplicate-alert problem; nothing is written.
- Matches what the dashboard has to display.

**Costs**
- There is no alert history or acknowledgement; that stays with the budget slice.

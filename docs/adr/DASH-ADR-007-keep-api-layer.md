# DASH-ADR-007: Keep the FastAPI endpoints and the dashboard view model

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-01 |
| Decided by | The user, with Claude Code |
| Type | Added |
| Reason given by the user | No |

## Original (Checkpoint 1)
Checkpoint 1 describes a `Dashboard` view and a React front end (Section 10), but no HTTP API and no view model class. The code has `api.py` (FastAPI, CORS for `http://localhost:5173`, `/api/accounts`, `/api/dashboard`) and `DashboardViewModel` in `dashboard_view.py`.

## New
Keep both and list them as additions to the design.

## Context: the user's reason
Answered "Ok keep it". Not stated by the user.

## Consequences (an assessment, not the user's words)
**Benefits**
- The front end has an endpoint to call.
- The `Dashboard` view's output is plain, testable data.

**Costs**
- Two modules the design document does not describe; the PDF should be updated to include them.

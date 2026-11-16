# DASH-ADR-015: Log API errors in the frontend and to a backend log file

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-16 |
| Decided by | Serena Lim |
| Type | Added |
| Reason given by the user | Yes |

## Original (Checkpoint 1)
Neither Checkpoint 1 nor `lim_a1_v3.pdf` mentions error logging or monitoring. Before this change the API returned 403/404/422 replies but recorded nothing; uvicorn only printed access lines to the terminal, and the page only showed the error text.

## New
* **Frontend** (`frontend/src/utils/errorLog.js`): every failed API call (4xx, 5xx, or network down as status `0`) is written to `console.error` and kept in an in-memory list of the last 50 entries (`getErrorLog()`, `clearErrorLog()`). The dashboard shows a friendly message (403, 404, server unreachable) and a **Retry** button.
* **Backend** (`backend/carewise/presentation/api.py`): logger `carewise.api` writes to `logs/api.log` (folder set by `CAREWISE_LOG_DIR`), rotated at 1 MB with 3 old copies. Exception handlers log every 4xx (WARNING) and every unexpected error (ERROR, with traceback), then reply exactly as FastAPI would; an unexpected error replies `500 {"detail": "Internal server error"}`. Successful replies are not logged. `logs/` is git-ignored.

## Context: the user's reason
"do we have a error log tracking, like if site not fetching data or if reach 404 error, will it be track?" Chose "Frontend + backend log file".

## Consequences (an assessment, not the user's words)
**Benefits**
- A 404 or a failed fetch now leaves a record with time, URL, status and detail.
- API replies are unchanged, so the frontend contract and existing tests are unaffected.

**Costs**
- The frontend log lives only in the open browser tab; it is not sent to the server.
- The log file is local to the machine running uvicorn; there is no central monitoring.
- Query strings (including `user_id`) are written to the log file.

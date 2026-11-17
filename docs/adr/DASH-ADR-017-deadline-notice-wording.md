# DASH-ADR-017: Deadline notice is one sentence

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-17 |
| Decided by | Serena Lim |
| Type | Changed |
| Reason given by the user | No (wording requested; no reason given) |

## Original (Checkpoint 1 and the Screen 1 wireframe)
- The wireframe shows two sentences: "$500 expires in 30 days. Deadline Dec 31, 2026."
- FR-03's example is "$500 remaining will expire on Dec 30, 2026".
- The code followed the wireframe. The page showed the first sentence in bold and "Deadline Dec 31, 2026." after it.

## New
`DeadlineNotification.build_message` returns one sentence:

| Days left | Message |
|---|---|
| 2 or more | "$1,171 will expire in 76 days on Dec 31, 2026." |
| 1 | "$500 will expire in 1 day on Mar 31, 2027." |
| 0 | "$500 will expire today on Dec 31, 2026." |

The grace-period deadline uses the same sentence with the grace end date. The rules that decide when the notice shows (90-day window, DASH-ADR-010) are unchanged.

The page shows "$1,171 will expire in 76 days" in bold and "on Dec 31, 2026." after it (`splitNotice` cuts at the last " on ").

## Context: the user's request
"$1,171 will expires in 76 days on Dec 31, 2026." can you update the alert on top to be this?

"will expires" was written as "will expire" (grammar), as with the over-limit notice in DASH-ADR-016.

## Consequences (an assessment, not the user's words)
- The amount, the days and the date are now one sentence, closer to FR-03's "will expire on" wording.
- The text no longer matches the Screen 1 wireframe exactly.
- Tests that pinned the old text were updated: `test_a2_slice.py` (9 messages) and the frontend `DeadlineNotice`, `Dashboard` and fixture strings.

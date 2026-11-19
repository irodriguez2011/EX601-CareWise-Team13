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
| 1 | "$500 will expire in 1 day on Dec 31, 2026." |
| 0 | "$500 will expire today on Dec 31, 2026." |

**Grace period (update, 2026-11-19).** When the money is left from a plan year that is in its approved grace period, the sentence says so and uses the grace end date:

| Days left | Message |
|---|---|
| 2 or more | "$600 will expire on Mar 31, 2027 after 80 days grace period ends." |
| 1 | "$600 will expire on Mar 31, 2027 after 1 day grace period ends." |
| 0 | "$600 will expire today on Mar 31, 2027 when the grace period ends." |

(First worded "$600 will expire in 80 days grace period on Mar 31, 2027."; reworded the same day, see Context.)

`DeadlineNotification.in_grace_period` is set by `evaluate` and picks the grace sentence. The page shows the part up to the date in bold ("$600 will expire on Mar 31, 2027") and the rest after it. The rules that decide when the notice shows (90-day window, DASH-ADR-010) are unchanged.

**No grace-period balance line.** The dashboard no longer shows "2026 grace period · $600 left of $2,000" under the Spent/Total bars. Grace-period money appears only in the deadline notice. The API still sends `grace_balance`; the page just doesn't show it.

The page shows "$1,171 will expire in 76 days" in bold and "on Dec 31, 2026." after it (`splitNotice` cuts at the last " on ").

## Context: the user's request
"$1,171 will expires in 76 days on Dec 31, 2026." can you update the alert on top to be this?

"will expires" was written as "will expire" (grammar), as with the over-limit notice in DASH-ADR-016.

Update (2026-11-19), from design feedback on the dashboard:
- On the grace line: "i do not want this message anymore here for grace period. instead will use the alert on top only. please remove all of this section grace period information."
- On the notice: "if its like this account example, and 600 is from 2026 grace, then show "$600 will expire in 80 days grace period on march 31, 2027." if not grace period ... then show "$600 will expire in 30 days on Dec 31, 2026"."

Reworded after review: "actually reword this to "$600 will expire on Mar 31, 2027 after 80 days grace period ends."". The 0-day case ("today … when the grace period ends") was not given and follows the same pattern.

The date keeps the short month used everywhere else ("Mar 31, 2027").

## Consequences (an assessment, not the user's words)
- The amount, the days and the date are now one sentence, closer to FR-03's "will expire on" wording.
- The text no longer matches the Screen 1 wireframe exactly.
- With a grace period, the notice is the only place that grace-period money shows on the dashboard.
- Tests that pinned the old text were updated: `test_a2_slice.py` (9 messages) and the frontend `DeadlineNotice`, `Dashboard` and fixture strings.

# DASH-ADR-013: The JSON cache follows the FDX layout; no live FDX integration

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-11-01 |
| Decided by | The user, with Claude Code |
| Type | Changed |
| Reason given by the user | Yes |

## Original (Checkpoint 1)
Checkpoint 1 says the data comes from "cached JSON" and puts linking a real FSA account (Plaid or an FSA API) out of scope. It gives no JSON layout. The earlier cache used CareWise's own snake_case names.

## New
`data/accounts.json` and `data/transactions.json` use an FDX-style layout: accounts wrapped in an account-type key (`depositAccount`) with `accountId`, `accountNumberDisplay`, `status`, `currency`; transactions in `depositTransaction` with `transactionId`, `accountId`, `postedTimestamp`, `amount`, `debitCreditMemo`; everything FDX has no field for goes in a `carewise` object. No FDX endpoint is called, so linking stays out of scope. Only `mapping.py`, `json_export.py` and `json_repositories.py` know the layout. The full table is in the README.

**Unverified assumptions (not stated by the user):** the field names inside accounts and transactions come from memory of common FDX usage, because the full specification needs registration at financialdataexchange.org. FDX has no public FSA account type, so the FSA is filed under `depositAccount`. Balances are not written, because spent and remaining are derived from transactions. Amounts are written as text so money never becomes a float, and a JSON number is also read. `CREDIT` transactions are rejected. Paging fields are left out.

## Context: the user's reason
"make sure the JSON is formatted to accept API from FSA open banking: US Flexible Spending Account (FSA) via FDX Standard"

## Consequences (an assessment, not the user's words)
**Benefits**
- A future FDX feed maps onto the same structure, and only the data layer changes.
- Domain classes and the controller did not change.

**Costs**
- The names must be checked against the FDX specification before a real feed is connected.
- The `carewise` extension block is not part of FDX; a real feed would not contain it.
- The Postgres tables are unchanged, so the JSON and the database now use different names.

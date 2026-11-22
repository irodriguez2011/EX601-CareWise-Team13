# Architecture decisions for the dashboard code

These records list every difference between this code and the Checkpoint 1 design
(`Checkpoint_1_EX601-CareWise-Team13.docx.pdf`). They are numbered `DASH-ADR-NNN`
so they do not clash with ADR-001 to ADR-003 in Checkpoint 1 or ADR-001 in
`lim_a1_v3.pdf`.

## How to read them
Each record has **Original (Checkpoint 1)** and **New**. The **Context** section
quotes the user's own reason when the user gave one; otherwise it says "Not stated
by the user" and no reason has been added. **Consequences** are an assessment,
not the user's words.

| Term | Meaning |
|---|---|
| Status: Accepted | decided and implemented on 2026-11-01 |
| Type: Added | in the code, not in the PDF |
| Type: Removed | taken out of the code (or the PDF's design) |
| Type: Changed | both have it, but differently |
| Type: Decision | a choice the PDF leaves open |
| Reason given | **Yes**: the user gave a reason (quoted). **No**: no reason from the user |

## Index
| ID | Decision | Type | Reason given |
|---|---|---|---|
| [DASH-ADR-001](DASH-ADR-001-source-of-truth.md) | Checkpoint 1 is the source of truth; lim_a1_v3 supplies scope only | Decision | No |
| [DASH-ADR-002](DASH-ADR-002-alerts-scope.md) | Alerts scope: deadline notice plus read-only budget alert flags | Decision | Yes |
| [DASH-ADR-003](DASH-ADR-003-remove-other-slice-code.md) | Remove code that belongs to other slices or has no caller | Removed | Yes |
| [DASH-ADR-004](DASH-ADR-004-postgres-local-dev.md) | PostgreSQL for local development; remove the SQLite stand-in | Removed | Yes |
| [DASH-ADR-005](DASH-ADR-005-test-strategy.md) | Tests run on the JSON cache and fakes by default; PostgreSQL tests need a DSN | Decision | No |
| [DASH-ADR-006](DASH-ADR-006-seed-file-name.md) | Seed file stays `sql/account.sql` | Decision | No |
| [DASH-ADR-007](DASH-ADR-007-keep-api-layer.md) | Keep the FastAPI endpoints and the dashboard view model | Added | No |
| [DASH-ADR-008](DASH-ADR-008-user-class.md) | Add a `User` class with all user information | Added | Yes |
| [DASH-ADR-009](DASH-ADR-009-user-id-format.md) | User ids are `u` plus 8 digits, never a name | Changed | Yes |
| [DASH-ADR-010](DASH-ADR-010-deadline-then-grace.md) | Deadline: annual deadline first, grace period end only after it passes | Decision | Yes |
| [DASH-ADR-011](DASH-ADR-011-grace-period-configurable.md) | Grace period stays configurable (any dates) | Decision | No |
| [DASH-ADR-012](DASH-ADR-012-keep-controller-methods.md) | Keep the four extra controller view methods | Decision | No |
| [DASH-ADR-013](DASH-ADR-013-json-follows-fdx.md) | The JSON cache follows the FDX layout; no live FDX integration | Changed | Yes |
| [DASH-ADR-014](DASH-ADR-014-one-shared-domain.md) | One shared domain model and repository interfaces for all three slices | Changed | Yes |
| [DASH-ADR-015](DASH-ADR-015-error-log.md) | Log API errors in the frontend and to a backend log file | Added | Yes |
| [DASH-ADR-016](DASH-ADR-016-refunds-and-overspending.md) | Remaining is never negative (budgets too); refunds reduce spent; overspending shows a notice | Decision | Yes |
| [DASH-ADR-017](DASH-ADR-017-deadline-notice-wording.md) | Deadline notice is one sentence: "$1,171 will expire in 76 days on Dec 31, 2026."; with a grace period: "$600 will expire on Mar 31, 2027 after 80 days grace period ends."; no grace-period balance line | Changed | Yes |

## Open items these records depend on
* DASH-ADR-013: the FDX field names are unverified until checked against the specification.
* DASH-ADR-009: Linda's and Sam's ids were made up as dummy data.
* DASH-ADR-003: `status`, `find_plan_year_by_year` and `spending_categories` were removed on judgement.

## Other slices
These slices number their records with their own prefix, so the IDs do not clash.

| ID | Slice | Decision |
|---|---|---|
| [BUDGET-ADR-001](BUDGET-ADR-001-budget-in-plan-year.md) | Category budgets | A new budget is stored in the plan year that contains its whole period |
| [BUDGET-ADR-002](BUDGET-ADR-002-no-budget-alert-strategy.md) | Category budgets | Do not introduce a budget alert strategy yet (previously ADR-001 in `docs/Budget.MD`) |
| [PRODUCTS-ADR-0001](PRODUCTS-ADR-0001-keep-fsa-eligibility-check-simple.md) | Products | Keep the FSA eligibility check simple instead of adding an eligibility rule interface (previously ADR-001 in `docs/BrowseProducts.MD`) |
| [PRODUCTS-ADR-0003](PRODUCTS-ADR-0003-show-budget-fit-as-a-derived-flag.md) | Products | Show whether a product fits the budget as a derived flag; also past years, change/remove (FR-16) and the planning rules the API enforces. Cited in code as "ADR-0003". |
| [PRODUCTS-ADR-0004](PRODUCTS-ADR-0004-product-photos-and-store-links.md) | Products | Free-license product photos and a "Find on FSA Store" search link; FSA Store's own photos are not used (their terms forbid reuse). |

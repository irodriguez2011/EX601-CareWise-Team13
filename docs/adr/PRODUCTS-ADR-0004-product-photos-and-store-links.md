# ADR-0004 (Products): Show free-license product photos and link to FSA Store; do not use FSA Store's photos

**Status:** Accepted by the slice owner, 2026-11-19. Team review in the PR.
**Date:** 2026-11-19
**Deciders:** Isamar Rodriguez (Products slice)
**Related:** [Browse products slice](../BrowseProducts.MD) (scope), [PRODUCTS-ADR-0003](PRODUCTS-ADR-0003-show-budget-fit-as-a-derived-flag.md), Checkpoint 1 §2.1 (FSA Store reviewed as an existing app, p. 3) and its stakeholder table (p. 2, "FSA product provider"), Screen 3 wireframe (image slot on each card), [photo credits](../../frontend/src/assets/products/CREDITS.md)

## Context

Each product card had a grey box that said "image". The wireframe always had an image there, and people recognise products faster from a picture than from a name. Members also need somewhere to actually buy what they plan.

What the slice already says:

- **Buying is out of scope.** A1 and Checkpoint 1 list "actually buying products or checking out" as out of scope; CareWise's comparison column says "planned purchases, total planned vs budget (no checkout)". The "linking" in the out-of-scope list is "linking an FSA account" (Feature 1), not linking to a store.
- **FSA Store is an existing app we reviewed** (Checkpoint 1 §2.1, "FSA Store budget-based deadline tool"), and it sells FSA-eligible products.
- **Stakeholder "FSA product provider":** "Oversees their product display on third-party platforms." Providers control how their products appear in apps like CareWise.
- Nothing in A1, Checkpoint 1, Checkpoint 2 or A2 mentions product images.

The obvious source of photos is FSA Store itself: every product has a page (e.g. `fsastore.com/…/40275.html`) with photos on its image server. Its Terms & Conditions (checked 2026-11-19, footer link "Terms of Use", `fsastore.com/terms-and-conditions`) say:

> "The Services and any Content (or portion thereof) may not be used, modified, reproduced, duplicated, copied, published, distributed, downloaded, … or otherwise exploited" (Content includes "images, photos, screenshots")

and forbid using "a robot, spider, manual and/or automatic processes, or devices to data-mine, data-crawl, scrape, or index the Services." Plain links to their pages copy nothing and are ordinary web use.

A second problem: our catalog items are generic ("Dental night guard, $39.99"), while FSA Store sells specific brands at their own prices. A real FSA Store product photo next to our price would suggest a match that does not exist.

## Decision

1. **Do not use FSA Store's photos** (not copied into the repo, not loaded from their image server, not scraped). Their Terms forbid it, and our generic items would not match their branded products anyway. The proper route would be the provider's permission (for example an affiliate or partner program), which fits the "FSA product provider" stakeholder but is not realistic for this project.
2. **Use free-license stock photos from Unsplash**, one per FSA-eligible product, stored in `frontend/src/assets/products/<product_id>.jpg`. The [Unsplash License](https://unsplash.com/license) allows free use, including commercially, without asking. Every photo was checked to be "Free to use under the Unsplash License" (no Unsplash+ photos) and to show **no brand names** (four first picks were replaced because they showed Sensodyne, Biosun, Garnier or a test-kit maker's name). Photographers are credited in `CREDITS.md` next to the photos, although the license does not require it. Photos are 480 × 320 (about 24 KB each, 528 KB for all 22).
3. **Each card links to FSA Store** with "Find on FSA Store ↗":
   - a **search** for the product name (`https://fsastore.com/search?q=<name>`), not a fixed product page, so it shows the real options without pretending ours is one of them, and needs no list of their product ids;
   - opens in a **new tab** (`target="_blank" rel="noopener noreferrer"`), so CareWise and the member's plan stay open;
   - **only the product name** goes in the URL, never the member's id, account or budget;
   - a small link under the description, **not the whole card**: the card holds the quantity box and Add button, a stray click would leave the app mid-plan, and a link wrapped around buttons is invalid HTML and confusing for keyboard and screen-reader users.
4. **The photo is decorative** (`alt=""`): it shows the product type, and the product name right below it says what it is. A product with no photo keeps the old placeholder. Past plan years show photos and links too (looking is fine; planning is not).
5. **Scope stays the same:** CareWise plans; buying happens on the retailer's site. `BrowseProducts.MD` records this in its scope.

## Options considered

| Option | Verdict |
|---|---|
| A. FSA Store's product photos (copy or hotlink) | **Rejected.** Their Terms forbid using or reproducing their images and scraping; it would also imply our generic item is their branded product. |
| B. Ask FSA Store for permission / join an affiliate program | **Not now.** The right route for a real product (and matches the "FSA product provider" stakeholder), but out of reach for a class project. Revisit if CareWise goes beyond the course. |
| C. Category icons (tooth, eye, pill…) | **Viable, not chosen.** Safe and light, but every product in a category looks the same; the owner wanted real photos. |
| D. Free-license photos (Unsplash) + FSA Store search link | **Chosen.** Real-looking photos with a clear license, credited; the link completes "plan here, buy there" without checkout. |
| E. Make the whole card a link to FSA Store | **Rejected.** Breaks the card's controls and accessibility (see Decision 3). |

## Consequences

- **Easier:** cards look like a real store; members can go from a plan to buying in one click; no licensing risk; no dependency on another site's image server staying up.
- **Harder:** the photos show the product *type*, not the exact item, and FSA Store's prices may differ from CareWise's planning estimates. `Products_FE.md` says so. A new catalog product needs a photo added (a test fails if an FSA-eligible product has none, or a photo has no credit).
- **To revisit:** if CareWise partners with a retailer (Option B), switch to their product data and images under that agreement, and record it in a new ADR that supersedes this one.

## Where it lives

| What | File |
|---|---|
| Photos and credits | `frontend/src/assets/products/*.jpg`, `frontend/src/assets/products/CREDITS.md` |
| Photo lookup and store link | `frontend/src/components/products/productMedia.js` |
| Card | `frontend/src/components/products/ProductCard.jsx` |
| Tests | `frontend/fe_test/productMedia.test.js` (every eligible product has a credited photo; link format), `frontend/fe_test/ProductsPage.test.jsx` (photo, fallback, link opens a new tab and carries no member data) |

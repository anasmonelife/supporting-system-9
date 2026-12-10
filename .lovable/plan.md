# Site and Admin Performance Recovery

## Goal
Make the site feel faster, prioritizing the Admin panel, without changing its permissions or workflows.

## Findings
- Visitor speed measurements returned no rows for the past seven days, so real-user page speed cannot yet be ranked.
- The slowest recorded database request loads all wards ordered by ward number: 113 calls, 129.72 ms average, 256.09 ms maximum. The wards table has about 2,377 rows, and the same full list is requested by Admin Locations, Jobs, and Staff.
- Current preview diagnostics report a duplicate `locationsQueryOptions` export and a missing `canAccessModule` import in the Admin Jobs page.

## Work
1. Clear the current preview errors so page performance can be evaluated against a working app.
2. Measure repeatable page-load timing across the public entry, sign-in, and Admin sections; treat these as preview measurements, not real-user metrics.
3. Reduce unnecessary Admin data transfer and repeated work, focusing first on the full wards list and shared location queries. Keep search, selection, and assignment behavior intact; paginate or narrow reads where the screen permits.
4. Review the remaining slow database requests and route loaders, changing only measured bottlenecks. Preserve sign-in, role checks, and private-data access.
5. Recheck affected screens and run focused tests; report what improved and what could not be verified without authenticated Admin access.

## Technical approach
- Reuse TanStack Query caching and route loaders already in the app; avoid client-side fetch-on-mount patterns.
- Do not add a database migration unless query-plan evidence shows an index is necessary; this repository's rules require schema changes through Lovable's database workflow.
- Compare the same preview routes before and after changes, and use real-visitor metrics only when enough readings exist.
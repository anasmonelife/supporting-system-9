# Staff dashboard and sign-in

## Build
- Add `/staff` with open assignments, dates, locations, categories, remaining slots, an Interested action, and a My Claimed Jobs section.
- Reveal the explanation and contact details only for successfully claimed jobs.
- Add separate staff mobile sign-in, allow only active staff accounts, and return them to `/staff`; keep Admin sign-in restricted to Admins and link both sign-in pages.
- Add unique page titles and descriptions for each new page.

## Security and data
- Align staff queries with the existing job-category mapping table and the claim RPC contract.
- Repair the migration sequence so the claim RPC derives the staff member from `auth.uid()`, checks active staff status, locks the job row, enforces one claim per staff member, and closes the last slot atomically.
- Keep protected details behind existing row-level security and authenticated server functions; never return those details for open, unclaimed jobs.

## Verification
- Add focused tests for the claim outcome and slot behavior, run affected tests, and check preview diagnostics.
- Verify separate staff sign-in, staff-only access, open-job listing, successful claim, and claimed details in the preview when staff credentials are available.

## Technical details
- Keep the dashboard and sign-in in TanStack route files, queries and mutations in `src/lib/*.functions.ts`, and preserve the existing server/client boundary. Do not edit generated route or Supabase type files by hand.

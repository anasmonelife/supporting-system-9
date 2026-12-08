# Jobs and staff workflow

## Scope
- Add `/admin/jobs` with a job creation form for title, summary and full explanation, contact details, categories, date range, panchayath/ward, and available slots; include a jobs management table with applicant/slot counts and safe status controls.
- Add the Jobs entry to the Admin sidebar.
- Add `/staff` with open jobs, claimed jobs, atomic claiming, and private contact/explanation details visible only for successfully claimed jobs.
- Keep the existing Admin sign-in unchanged while the separate staff sign-in question is open.

## Implementation
- Reuse existing category/location queries, job schemas, server functions, route access checks, and shared admin UI patterns.
- Align job queries with the actual `job_category_mappings` table; replace the stale claim call with `claim_job_slot(_job_id)`.
- Add a migration that removes the caller-supplied staff-ID RPC overload and restores the one-argument `SECURITY DEFINER` function, validating the requester through `auth.uid()`, active staff status, and a row lock before changing the slot count.
- Keep admin operations protected by the existing Admin/Super Admin checks and staff reads under the signed-in user's row-level access. Do not expose private details in open-job results.
- Add route-specific metadata and focused tests for job validation, available-slot behavior, and the signed-in-only claim contract. Record the server/client boundary in `AGENTS.md`.

## Technical details
- Add route files `src/routes/admin.jobs.tsx` and `src/routes/staff.tsx`; let TanStack regenerate `src/routeTree.gen.ts`.
- Update `src/components/admin/admin-shell.tsx`, `src/lib/jobs.functions.ts`, and `src/lib/jobs.types.ts`; add job query options in a focused `src/lib/jobs-queries.ts` file.
- Add one SQL migration under `supabase/migrations/`; no new tables are needed.
- Add or update tests alongside the current job schema tests. Do not edit generated Supabase or TanStack files by hand.
- Staff login remains unchanged unless the user chooses the separate sign-in option.
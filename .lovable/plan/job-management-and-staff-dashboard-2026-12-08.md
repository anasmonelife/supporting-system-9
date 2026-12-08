# Job management and staff dashboard

## Build
- Add a job admin page at `/admin/jobs` with a create form, category and location selectors, available-slot totals, status, applicant counts, and applicant names.
- Add a staff page at `/staff` with open jobs, an Interested action, remaining slots, and a My Claimed Jobs section showing protected details only after a successful claim.
- Route staff through the existing mobile sign-in to `/staff`, while admins continue to `/admin`.

## Security and data
- Add jobs, job-category links, private job details, and job applications with row-level security and scoped grants.
- Keep protected explanation/contact details separate from broadly readable job listings; only admins and the job's applicants can read them.
- Add an authenticated database RPC that locks the job row, checks staff eligibility and capacity, prevents duplicate claims, and locks a job when the last slot is claimed.
- Keep privileged reads and writes in authenticated server functions; validate administrator access before any elevated applicant/profile lookup.

## Verification
- Add focused tests for job form and slot-count rules, run the affected tests, check the current preview build logs, and verify the main page states in the preview.
- Confirm the database migration and policies before reporting completion; a real signed-in claim flow depends on available staff credentials.

## Technical details
- Use the existing TanStack Start and Supabase patterns, an application-owned type extension rather than editing generated Supabase types, and the database migration tool for schema changes.

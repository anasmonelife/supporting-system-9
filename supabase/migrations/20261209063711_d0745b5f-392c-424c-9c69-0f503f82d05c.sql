REVOKE ALL ON FUNCTION public.claim_job_slot(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_job_slot(uuid) TO authenticated, service_role;
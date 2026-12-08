REVOKE ALL ON FUNCTION public.claim_job_slot(uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.claim_job_slot(_job_id uuid, _staff_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  target_job public.jobs%ROWTYPE;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.profiles p ON p.user_id = ur.user_id
    JOIN public.staff_members sm ON sm.user_id = ur.user_id
    WHERE ur.user_id = _staff_id
      AND ur.role = 'staff'
      AND p.is_active
      AND sm.is_active
  ) THEN
    RAISE EXCEPTION 'An active staff account is required';
  END IF;

  SELECT * INTO target_job
  FROM public.jobs
  WHERE id = _job_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Job not found';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.job_applications ja
    WHERE ja.job_id = _job_id AND ja.staff_id = _staff_id AND ja.status = 'applied'
  ) THEN
    RETURN 'already_claimed';
  END IF;

  IF target_job.status <> 'open' THEN
    RETURN 'closed';
  END IF;

  IF target_job.current_applied_count >= target_job.available_slots THEN
    UPDATE public.jobs SET status = 'locked' WHERE id = _job_id;
    RETURN 'full';
  END IF;

  INSERT INTO public.job_applications (job_id, staff_id, status)
  VALUES (_job_id, _staff_id, 'applied');

  UPDATE public.jobs
  SET current_applied_count = current_applied_count + 1,
      status = CASE
        WHEN current_applied_count + 1 >= available_slots THEN 'locked'::public.job_status
        ELSE 'open'::public.job_status
      END
  WHERE id = _job_id;

  RETURN 'claimed';
END;
$$;
REVOKE ALL ON FUNCTION public.claim_job_slot(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_job_slot(uuid, uuid) TO service_role;
CREATE INDEX IF NOT EXISTS idx_jobs_created_by ON public.jobs(created_by);
CREATE INDEX IF NOT EXISTS idx_jobs_panchayath_id ON public.jobs(panchayath_id);
CREATE INDEX IF NOT EXISTS idx_jobs_ward_id ON public.jobs(ward_id);
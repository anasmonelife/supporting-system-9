DO $$ BEGIN CREATE TYPE public.job_status AS ENUM ('open', 'locked', 'closed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.job_application_status AS ENUM ('applied'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT USAGE ON TYPE public.job_status TO authenticated, service_role;
GRANT USAGE ON TYPE public.job_application_status TO authenticated, service_role;

CREATE TABLE public.jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  short_description text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  panchayath_id uuid NOT NULL REFERENCES public.panchayaths(id) ON DELETE RESTRICT,
  ward_id uuid NOT NULL REFERENCES public.wards(id) ON DELETE RESTRICT,
  available_slots integer NOT NULL DEFAULT 1,
  current_applied_count integer NOT NULL DEFAULT 0,
  status public.job_status NOT NULL DEFAULT 'open',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.jobs TO authenticated;
GRANT ALL ON public.jobs TO service_role;
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Administrators can view jobs" ON public.jobs FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'super_admin'));
CREATE TRIGGER jobs_updated_at BEFORE UPDATE ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.job_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status public.job_application_status NOT NULL DEFAULT 'applied',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_id, staff_id)
);
GRANT SELECT ON public.job_applications TO authenticated;
GRANT ALL ON public.job_applications TO service_role;
ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view their own job claims" ON public.job_applications FOR SELECT TO authenticated
USING (staff_id = auth.uid() AND public.has_role(auth.uid(), 'staff'));
CREATE POLICY "Administrators can view job applicants" ON public.job_applications FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'super_admin'));
CREATE TRIGGER job_applications_updated_at BEFORE UPDATE ON public.job_applications FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.job_private_details (
  job_id uuid PRIMARY KEY REFERENCES public.jobs(id) ON DELETE CASCADE,
  job_explanation text NOT NULL,
  contact_person_name text NOT NULL,
  contact_phone_number text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.job_private_details TO authenticated;
GRANT ALL ON public.job_private_details TO service_role;
ALTER TABLE public.job_private_details ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Administrators can view private job details" ON public.job_private_details FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "Claimed staff can view private job details" ON public.job_private_details FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'staff')
  AND EXISTS (SELECT 1 FROM public.staff_members sm WHERE sm.user_id = auth.uid() AND sm.is_active)
  AND EXISTS (
    SELECT 1 FROM public.job_applications ja
    WHERE ja.job_id = job_private_details.job_id AND ja.staff_id = auth.uid() AND ja.status = 'applied'
  )
);
CREATE TRIGGER job_private_details_updated_at BEFORE UPDATE ON public.job_private_details FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.job_category_mappings (
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.job_categories(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (job_id, category_id)
);
GRANT SELECT ON public.job_category_mappings TO authenticated;
GRANT ALL ON public.job_category_mappings TO service_role;
ALTER TABLE public.job_category_mappings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Administrators can view job category mappings" ON public.job_category_mappings FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "Active staff can view categories for open or claimed jobs" ON public.job_category_mappings FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'staff')
  AND EXISTS (SELECT 1 FROM public.staff_members sm WHERE sm.user_id = auth.uid() AND sm.is_active)
  AND EXISTS (
    SELECT 1 FROM public.jobs j
    WHERE j.id = job_category_mappings.job_id
      AND (j.status = 'open' OR EXISTS (
        SELECT 1 FROM public.job_applications ja
        WHERE ja.job_id = j.id AND ja.staff_id = auth.uid() AND ja.status = 'applied'
      ))
  )
);
CREATE TRIGGER job_category_mappings_updated_at BEFORE UPDATE ON public.job_category_mappings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Active staff can view open and claimed jobs" ON public.jobs FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'staff')
  AND EXISTS (SELECT 1 FROM public.staff_members sm WHERE sm.user_id = auth.uid() AND sm.is_active)
  AND (
    status = 'open'
    OR EXISTS (
      SELECT 1 FROM public.job_applications ja
      WHERE ja.job_id = jobs.id AND ja.staff_id = auth.uid() AND ja.status = 'applied'
    )
  )
);
CREATE POLICY "Active staff can read active job categories" ON public.job_categories FOR SELECT TO authenticated
USING (
  is_active
  AND public.has_role(auth.uid(), 'staff')
  AND EXISTS (SELECT 1 FROM public.staff_members sm WHERE sm.user_id = auth.uid() AND sm.is_active)
);
CREATE POLICY "Active staff can read active panchayaths" ON public.panchayaths FOR SELECT TO authenticated
USING (
  is_active
  AND public.has_role(auth.uid(), 'staff')
  AND EXISTS (SELECT 1 FROM public.staff_members sm WHERE sm.user_id = auth.uid() AND sm.is_active)
);
CREATE POLICY "Active staff can read active wards" ON public.wards FOR SELECT TO authenticated
USING (
  is_active
  AND public.has_role(auth.uid(), 'staff')
  AND EXISTS (SELECT 1 FROM public.staff_members sm WHERE sm.user_id = auth.uid() AND sm.is_active)
);

CREATE OR REPLACE FUNCTION public.validate_job_slot_state()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.end_date < NEW.start_date THEN
    RAISE EXCEPTION 'Job end date must be on or after the start date';
  END IF;
  IF NEW.available_slots < 1 THEN
    RAISE EXCEPTION 'A job must have at least one available staff slot';
  END IF;
  IF NEW.current_applied_count < 0 OR NEW.current_applied_count > NEW.available_slots THEN
    RAISE EXCEPTION 'The claimed slot count is outside the available range';
  END IF;
  IF NEW.current_applied_count = NEW.available_slots AND NEW.status = 'open' THEN
    NEW.status := 'locked';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER jobs_validate_slot_state BEFORE INSERT OR UPDATE OF start_date, end_date, available_slots, current_applied_count, status ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.validate_job_slot_state();

CREATE OR REPLACE FUNCTION public.claim_job_slot(_job_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requester uuid := auth.uid();
  target_job public.jobs%ROWTYPE;
BEGIN
  IF requester IS NULL
    OR NOT public.has_role(requester, 'staff')
    OR NOT EXISTS (SELECT 1 FROM public.staff_members sm WHERE sm.user_id = requester AND sm.is_active)
  THEN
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
    WHERE ja.job_id = _job_id AND ja.staff_id = requester AND ja.status = 'applied'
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
  VALUES (_job_id, requester, 'applied');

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
REVOKE ALL ON FUNCTION public.claim_job_slot(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_job_slot(uuid) TO authenticated, service_role;
CREATE INDEX idx_jobs_status_start_date ON public.jobs(status, start_date);
CREATE INDEX idx_job_applications_staff_id ON public.job_applications(staff_id);
CREATE INDEX idx_job_category_mappings_category_id ON public.job_category_mappings(category_id);
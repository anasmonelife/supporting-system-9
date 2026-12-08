DROP POLICY IF EXISTS "Active staff can view open and claimed jobs" ON public.jobs;
DROP POLICY IF EXISTS "Administrators can view jobs" ON public.jobs;
CREATE POLICY "Jobs visible to active staff and administrators" ON public.jobs FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'super_admin')
  OR (
    public.has_role(auth.uid(), 'staff')
    AND EXISTS (SELECT 1 FROM public.staff_members sm WHERE sm.user_id = auth.uid() AND sm.is_active)
    AND (
      status = 'open'
      OR EXISTS (
        SELECT 1 FROM public.job_applications ja
        WHERE ja.job_id = jobs.id AND ja.staff_id = auth.uid() AND ja.status = 'applied'
      )
    )
  )
);

DROP POLICY IF EXISTS "Staff can view their own job claims" ON public.job_applications;
DROP POLICY IF EXISTS "Administrators can view job applicants" ON public.job_applications;
CREATE POLICY "Job claims visible to their staff and administrators" ON public.job_applications FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'super_admin')
  OR (
    staff_id = auth.uid()
    AND public.has_role(auth.uid(), 'staff')
    AND EXISTS (SELECT 1 FROM public.staff_members sm WHERE sm.user_id = auth.uid() AND sm.is_active)
  )
);

DROP POLICY IF EXISTS "Administrators can view private job details" ON public.job_private_details;
DROP POLICY IF EXISTS "Claimed staff can view private job details" ON public.job_private_details;
CREATE POLICY "Private job details visible to administrators and claimants" ON public.job_private_details FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'super_admin')
  OR (
    public.has_role(auth.uid(), 'staff')
    AND EXISTS (SELECT 1 FROM public.staff_members sm WHERE sm.user_id = auth.uid() AND sm.is_active)
    AND EXISTS (
      SELECT 1 FROM public.job_applications ja
      WHERE ja.job_id = job_private_details.job_id AND ja.staff_id = auth.uid() AND ja.status = 'applied'
    )
  )
);

DROP POLICY IF EXISTS "Administrators can view job category mappings" ON public.job_category_mappings;
DROP POLICY IF EXISTS "Active staff can view categories for open or claimed jobs" ON public.job_category_mappings;
CREATE POLICY "Job categories visible to active staff and administrators" ON public.job_category_mappings FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'super_admin')
  OR (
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
  )
);

DROP POLICY IF EXISTS "Admins can read job categories" ON public.job_categories;
DROP POLICY IF EXISTS "Active staff can read active job categories" ON public.job_categories;
CREATE POLICY "Job categories visible to active staff and administrators" ON public.job_categories FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'super_admin')
  OR (
    is_active
    AND public.has_role(auth.uid(), 'staff')
    AND EXISTS (SELECT 1 FROM public.staff_members sm WHERE sm.user_id = auth.uid() AND sm.is_active)
  )
);

DROP POLICY IF EXISTS "Admins can read panchayaths" ON public.panchayaths;
DROP POLICY IF EXISTS "Active staff can read active panchayaths" ON public.panchayaths;
CREATE POLICY "Panchayaths visible to active staff and administrators" ON public.panchayaths FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'super_admin')
  OR (
    is_active
    AND public.has_role(auth.uid(), 'staff')
    AND EXISTS (SELECT 1 FROM public.staff_members sm WHERE sm.user_id = auth.uid() AND sm.is_active)
  )
);

DROP POLICY IF EXISTS "Admins can read wards" ON public.wards;
DROP POLICY IF EXISTS "Active staff can read active wards" ON public.wards;
CREATE POLICY "Wards visible to active staff and administrators" ON public.wards FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'super_admin')
  OR (
    is_active
    AND public.has_role(auth.uid(), 'staff')
    AND EXISTS (SELECT 1 FROM public.staff_members sm WHERE sm.user_id = auth.uid() AND sm.is_active)
  )
);
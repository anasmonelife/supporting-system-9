import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

import { asJobsClient, type JobsClient, type JobsDatabase, type JobStatus } from "./jobs.types";
import { claimJobSchema, jobCreateSchema, jobStatusSchema } from "./jobs.schemas";

type BaseClient = SupabaseClient<Database>;

async function assertJobAdmin(supabase: BaseClient, userId: string) {
  const [admin, superAdmin] = await Promise.all([
    supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
    supabase.rpc("has_role", { _user_id: userId, _role: "super_admin" }),
  ]);
  if ((!admin.data || admin.error) && (!superAdmin.data || superAdmin.error)) {
    throw new Error("You do not have permission to manage jobs.");
  }
}

async function assertActiveStaff(supabase: JobsClient, userId: string) {
  const { data: isStaff, error: roleError } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "staff",
  });
  if (roleError || !isStaff) throw new Error("An active staff account is required.");

  const { data: staff, error: staffError } = await supabase
    .from("staff_members")
    .select("user_id, is_active")
    .eq("user_id", userId)
    .maybeSingle();
  if (staffError || !staff?.is_active) throw new Error("An active staff account is required.");
}

function adminJobsClient(client: BaseClient): JobsClient {
  return client as unknown as SupabaseClient<JobsDatabase>;
}

export type AdminJob = {
  id: string;
  title: string;
  short_description: string;
  start_date: string;
  end_date: string;
  panchayath_id: string | null;
  ward_id: string | null;
  available_slots: number;
  current_applied_count: number;
  status: JobStatus;
  created_at: string;
  completed_at: string | null;
  location: string;
  category_names: string[];
  details: {
    job_explanation: string;
    contact_person_name: string;
    contact_phone_number: string;
  } | null;
  // Line 61-73: Add the missing '};' after applicants
  applicants: {
    staff_id: string;
    full_name: string;
    mobile_number: string | null;
    applied_at: string;
    work_status: import("./jobs.types").StaffWorkStatus;
    remarks: string | null;
    status_updated_at: string | null;
  }[];
};

export type StaffJob = Omit<AdminJob, "applicants"> & {

  is_claimed: boolean;
  details: AdminJob["details"];
  work_status?: import("./jobs.types").StaffWorkStatus;
  remarks?: string | null;
  status_updated_at?: string | null;
};


export const listAdminJobs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminJob[]> => {
    await assertJobAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = adminJobsClient(supabaseAdmin);
    const { data: jobs, error: jobsError } = await db
      .from("jobs")
      .select("*")
      .order("created_at", { ascending: false });
    if (jobsError) throw new Error("Could not load jobs.");
    if (!jobs?.length) return [];

    const jobIds = jobs.map((job) => job.id);
    const wardIds = [...new Set(jobs.map((job) => job.ward_id).filter((id): id is string => id !== null))];
    const panchayathIds = [
      ...new Set(jobs.map((job) => job.panchayath_id).filter((id): id is string => id !== null)),
    ];

    const [detailsResult, assignmentsResult, applicationsResult, panchayathsResult, wardsResult] =
      await Promise.all([
        db.from("job_private_details").select("*").in("job_id", jobIds),
        db.from("job_category_mappings").select("job_id, category_id").in("job_id", jobIds),
        db
                 
          .from("job_applications")
          .select("job_id, staff_id, created_at, work_status, remarks, status_updated_at")
          .in("job_id", jobIds)
          .eq("status", "applied"),

        panchayathIds.length
          ? db.from("panchayaths").select("id, name").in("id", panchayathIds)
          : Promise.resolve({ data: [], error: null }),
        wardIds.length
          ? db.from("wards").select("id, panchayath_id, ward_number, ward_name").in("id", wardIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
    if (
      detailsResult.error ||
      assignmentsResult.error ||
      applicationsResult.error ||
      panchayathsResult.error ||
      wardsResult.error
    ) {
      throw new Error("Could not load job details.");
    }

    const categoryIds = [...new Set((assignmentsResult.data ?? []).map((row) => row.category_id))];
    const staffIds = [...new Set((applicationsResult.data ?? []).map((row) => row.staff_id))];
    const [categoriesResult, profilesResult] = await Promise.all([
      categoryIds.length
        ? db.from("job_categories").select("id, name").in("id", categoryIds)
        : Promise.resolve({ data: [], error: null }),
            staffIds.length
        ? db.from("profiles").select("user_id, full_name, mobile_number").in("user_id", staffIds)
        : Promise.resolve({ data: [], error: null }),

    ]);
    if (categoriesResult.error || profilesResult.error) {
      throw new Error("Could not load job applicants and categories.");
    }

    const detailsByJob = new Map((detailsResult.data ?? []).map((item) => [item.job_id, item]));
    const categoryNameById = new Map((categoriesResult.data ?? []).map((item) => [item.id, item.name]));
    const panchayathById = new Map((panchayathsResult.data ?? []).map((item) => [item.id, item.name]));
    const wardById = new Map((wardsResult.data ?? []).map((item) => [item.id, item]));
   
    const profileById = new Map(
      (profilesResult.data ?? []).map((item) => [
        item.user_id,
        { full_name: item.full_name, mobile_number: item.mobile_number },
      ])
    );

    return jobs.map((job) => {
      const ward = job.ward_id ? wardById.get(job.ward_id) : undefined;
      const details = detailsByJob.get(job.id);
      const panchayathName = job.panchayath_id
        ? (panchayathById.get(job.panchayath_id) ?? "Panchayath")
        : "All Panchayaths";
      const wardName = job.ward_id
        ? `Ward ${ward?.ward_number ?? "—"}${ward?.ward_name ? ` · ${ward.ward_name}` : ""}`
        : "All Wards";
      return {
        id: job.id,
        title: job.title,
        short_description: job.short_description,
        start_date: job.start_date,
        end_date: job.end_date,
        created_at: job.created_at,
        completed_at: job.completed_at,
        panchayath_id: job.panchayath_id,
        ward_id: job.ward_id,
        available_slots: job.available_slots,
        current_applied_count: job.current_applied_count,
        status: job.status,
        location: `${panchayathName} · ${wardName}`,
        category_names: (assignmentsResult.data ?? [])
          .filter((assignment) => assignment.job_id === job.id)
          .map((assignment) => categoryNameById.get(assignment.category_id) ?? "Job category"),
        details: details
          ? {
              job_explanation: details.job_explanation,
              contact_person_name: details.contact_person_name,
              contact_phone_number: details.contact_phone_number,
            }
          : null,
                applicants: (applicationsResult.data ?? [])
          .filter((application) => application.job_id === job.id)
          .map((application) => {
            const profile = profileById.get(application.staff_id);
            return {
              staff_id: application.staff_id,
              full_name: profile?.full_name ?? "Staff member",
              mobile_number: profile?.mobile_number ?? null,
              applied_at: application.created_at,
              work_status: (application.work_status as any) ?? "assigned",
              remarks: application.remarks ?? null,
              status_updated_at: application.status_updated_at ?? null,
            };
          }),

      };
    });
  });

export const createJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => jobCreateSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertJobAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = adminJobsClient(supabaseAdmin);
    const [categoriesResult, panchayathResult, wardResult] = await Promise.all([
      db
        .from("job_categories")
        .select("id")
        .in("id", data.category_ids)
        .eq("is_active", true),
      data.panchayath_id
        ? db.from("panchayaths").select("id").eq("id", data.panchayath_id).eq("is_active", true).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      data.panchayath_id && data.ward_id
        ? db
            .from("wards")
            .select("id, panchayath_id")
            .eq("id", data.ward_id)
            .eq("is_active", true)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (
      categoriesResult.error ||
      categoriesResult.data?.length !== data.category_ids.length ||
      (data.panchayath_id && (panchayathResult.error || !panchayathResult.data)) ||
      (data.ward_id &&
        (!data.panchayath_id ||
          wardResult.error ||
          !wardResult.data ||
          wardResult.data.panchayath_id !== data.panchayath_id))
    ) {
      throw new Error("Choose active categories and a ward in the selected panchayath.");
    }

    const { data: job, error: jobError } = await db
      .from("jobs")
      .insert({
        title: data.title,
        short_description: data.short_description,
        start_date: data.start_date,
        end_date: data.end_date,
        panchayath_id: data.panchayath_id ?? null,
        ward_id: data.ward_id ?? null,
        available_slots: data.available_slots,
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (jobError || !job) throw new Error("Could not create this job.");

    const { error: detailsError } = await db.from("job_private_details").insert({
      job_id: job.id,
      job_explanation: data.job_explanation,
      contact_person_name: data.contact_person_name,
      contact_phone_number: data.contact_phone_number,
    });
    const { error: assignmentsError } = await db.from("job_category_mappings").insert(
      data.category_ids.map((category_id) => ({ job_id: job.id, category_id })),
    );
    if (detailsError || assignmentsError) {
      await db.from("jobs").delete().eq("id", job.id);
      throw new Error("Could not finish saving the job. Please try again.");
    }
    return { ok: true };
  });

export const updateJobStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => jobStatusSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertJobAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = adminJobsClient(supabaseAdmin);

    const { data: job, error: jobError } = await db
      .from("jobs")
      .select("status, available_slots, current_applied_count, completed_at")
      .eq("id", data.job_id)
      .maybeSingle();

    if (jobError || !job) throw new Error("Job not found.");

    if (data.status === "open" && job.current_applied_count >= job.available_slots) {
      throw new Error("A job with all slots filled cannot be set to open.");
    }

    const update: { status: JobStatus; completed_at?: string | null } = {
      status: data.status,
    };

    if (data.status === "completed") {
      update.completed_at = new Date().toISOString();
    } else if (job.completed_at) {
      update.completed_at = null;
    }

    const { error } = await db.from("jobs").update(update).eq("id", data.job_id);
    if (error) throw new Error("Could not update the job status.");
    return { ok: true };
  });

import { z } from "zod";

export const updateStaffWorkStatusSchema = z.object({
  jobId: z.string().uuid("Invalid job ID"),
  workStatus: z.enum(["assigned", "in_progress", "completed", "unable_to_complete"]),
  remarks: z.string().max(1000, "Remarks must be 1000 characters or less").optional(),
});

// Line 319-335: Standardize createServerFn inputValidator & data
export const updateStaffJobStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => updateStaffWorkStatusSchema.parse(input))
  .handler(async ({ data, context }) => {
    const db = asJobsClient(context.supabase);
    await assertActiveStaff(db, context.userId);

    const { error } = await db
      .from("job_applications")
      .update({
        work_status: data.workStatus,
        remarks: data.remarks?.trim() || null,
        status_updated_at: new Date().toISOString(),
      })
      .eq("job_id", data.jobId)
      .eq("staff_id", context.userId);

    if (error) {
      throw new Error(`Failed to update job status: ${error.message}`);
    }

    return { success: true };
  });


export const listStaffJobs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<StaffJob[]> => {
    const db = asJobsClient(context.supabase);
    await assertActiveStaff(db, context.userId);

    const { data: applications, error: applicationsError } = await db
      .from("job_applications")
      .select("job_id, work_status, remarks, status_updated_at")
      .eq("staff_id", context.userId)
      .eq("status", "applied");

    if (applicationsError) throw new Error("Could not load your claimed jobs.");

    const appMap = new Map((applications ?? []).map((app) => [app.job_id, app]));
    const claimedIds = [...appMap.keys()];

    const [openJobsResult, claimedJobsResult] = await Promise.all([
      db.from("jobs").select("*").eq("status", "open").order("start_date"),
      claimedIds.length
        ? db.from("jobs").select("*").in("id", claimedIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (openJobsResult.error || claimedJobsResult.error) {
      throw new Error("Could not load available jobs.");
    }

    const jobsById = new Map(
      [...(openJobsResult.data ?? []), ...(claimedJobsResult.data ?? [])].map((job) => [job.id, job]),
    );
    const jobs = [...jobsById.values()];
    if (!jobs.length) return [];

    const jobIds = jobs.map((job) => job.id);
    const panchayathIds = [
      ...new Set(jobs.map((job) => job.panchayath_id).filter((id): id is string => id !== null)),
    ];
    const wardIds = [...new Set(jobs.map((job) => job.ward_id).filter((id): id is string => id !== null))];

    const [assignmentsResult, detailsResult, panchayathsResult, wardsResult] = await Promise.all([
      db.from("job_category_mappings").select("job_id, category_id").in("job_id", jobIds),
      claimedIds.length
        ? db.from("job_private_details").select("*").in("job_id", claimedIds)
        : Promise.resolve({ data: [], error: null }),
      panchayathIds.length
        ? db.from("panchayaths").select("id, name").in("id", panchayathIds)
        : Promise.resolve({ data: [], error: null }),
      wardIds.length
        ? db.from("wards").select("id, ward_number, ward_name").in("id", wardIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (
      assignmentsResult.error ||
      detailsResult.error ||
      panchayathsResult.error ||
      wardsResult.error
    ) {
      throw new Error("Could not load job information.");
    }

    const categoryIds = [...new Set((assignmentsResult.data ?? []).map((assignment) => assignment.category_id))];
    const categoriesResult = categoryIds.length
      ? await db.from("job_categories").select("id, name").in("id", categoryIds)
      : { data: [], error: null };
    if (categoriesResult.error) throw new Error("Could not load job categories.");

    const categoryNameById = new Map((categoriesResult.data ?? []).map((item) => [item.id, item.name]));
    const detailsByJob = new Map((detailsResult.data ?? []).map((item) => [item.job_id, item]));
    const panchayathById = new Map((panchayathsResult.data ?? []).map((item) => [item.id, item.name]));
    const wardById = new Map((wardsResult.data ?? []).map((item) => [item.id, item]));

    return jobs.map((job) => {
      const ward = job.ward_id ? wardById.get(job.ward_id) : undefined;
      const details = detailsByJob.get(job.id);
      const panchayathName = job.panchayath_id
        ? (panchayathById.get(job.panchayath_id) ?? "Panchayath")
        : "All Panchayaths";
      const wardName = job.ward_id
        ? `Ward ${ward?.ward_number ?? "—"}${ward?.ward_name ? ` · ${ward.ward_name}` : ""}`
        : "All Wards";
      const app = appMap.get(job.id);

      return {
        id: job.id,
        title: job.title,
        short_description: job.short_description,
        start_date: job.start_date,
        end_date: job.end_date,
        panchayath_id: job.panchayath_id,
        ward_id: job.ward_id,
        available_slots: job.available_slots,
        current_applied_count: job.current_applied_count,
        status: job.status,
        created_at: job.created_at,
        completed_at: job.completed_at,
        location: `${panchayathName} · ${wardName}`,
        category_names: (assignmentsResult.data ?? [])
          .filter((assignment) => assignment.job_id === job.id)
          .map((assignment) => categoryNameById.get(assignment.category_id) ?? "Job category"),
        details: details
          ? {
              job_explanation: details.job_explanation,
              contact_person_name: details.contact_person_name,
              contact_phone_number: details.contact_phone_number,
            }
          : null,
        applicants: [],
        is_claimed: !!app,
        work_status: (app?.work_status as any) ?? "assigned",
        remarks: app?.remarks ?? null,
        status_updated_at: app?.status_updated_at ?? null,
      };
    });
  });
export const claimJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => claimJobSchema.parse(input))
  .handler(async ({ data, context }) => {
    const db = asJobsClient(context.supabase);
    await assertActiveStaff(db, context.userId);
    const { data: result, error } = await db.rpc("claim_job_slot", { _job_id: data.job_id });
    if (error) throw new Error("Could not claim this job. Refresh and try again.");
    return { status: result };
  });


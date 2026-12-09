import {
  Calendar,
  ClipboardList,
  Eye,
  MapPin,
  Phone,
  RotateCcw,
  User,
  Users,
  X,
} from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";


import { useState, type FormEvent } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";

import { useServerFn } from "@tanstack/react-start";

import { AdminPageHeader, FormField, InlineError } from "@/components/admin/admin-shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { categoriesQueryOptions, locationsQueryOptions } from "@/lib/admin-data";
import { adminJobsQueryOptions } from "@/lib/admin-queries";
import { getCurrentUserAccess } from "@/lib/backoffice.functions";
import { createJob, updateJobStatus } from "@/lib/jobs.functions";
import { jobCreateSchema } from "@/lib/jobs.schemas";
import type { AdminJob } from "@/lib/jobs.functions";
import type { JobStatus } from "@/lib/jobs.types";

export const Route = createFileRoute("/admin/jobs")({
  beforeLoad: async () => {
    const access = await getCurrentUserAccess();
    if (!access || (access.role !== "admin" && access.role !== "super_admin")) {
      throw redirect({ to: "/admin" });
    }
  },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(adminJobsQueryOptions),
      context.queryClient.ensureQueryData(categoriesQueryOptions),
      context.queryClient.ensureQueryData(locationsQueryOptions),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Elife Operations | Jobs" },
      {
        name: "description",
        content: "Create and manage staff jobs, locations, schedules, and available slots.",
      },
      { property: "og:title", content: "Elife Operations | Jobs" },
      {
        property: "og:description",
        content: "Create and manage staff jobs, locations, schedules, and available slots.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AdminJobsPage,
});

function statusLabel(status: JobStatus) {
  if (status === "locked") return "Fully staffed";
  return status === "open" ? "Open" : "Closed";
}

function StatusBadge({ status }: { status: JobStatus }) {
  return (
    <Badge variant={status === "open" ? "default" : status === "locked" ? "secondary" : "outline"}>
      {statusLabel(status)}
    </Badge>
  );
}
function JobStatusAction({
  job,
  busy,
  onChange,
}: {
  job: AdminJob;
  busy: boolean;
  onChange: (jobId: string, status: "open" | "closed") => void;
}) {
  if (job.status === "locked")
    return <span className="text-sm text-muted-foreground">All slots filled</span>;
  const nextStatus = job.status === "open" ? "closed" : "open";
  const label = nextStatus === "closed" ? "Close" : "Reopen";
  const Icon = nextStatus === "closed" ? X : RotateCcw;

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={busy || (nextStatus === "open" && job.current_applied_count >= job.available_slots)}
      onClick={() => onChange(job.id, nextStatus)}
    >
      <Icon aria-hidden="true" />
      {label}
    </Button>
  );
}

function JobRow({jobs.map((job) => (
  <JobRow
    key={job.id}
    job={job}
    busy={busyJobId === job.id}
    onChange={(jobId, status) => void changeStatus(jobId, status)}
    onSelect={setSelectedJob}
  />
))}

  {
  job,
  busy,
  onChange,
  onSelect,
}: {
  job: AdminJob;
  busy: boolean;
  onChange: (jobId: string, status: "open" | "closed") => void;
  onSelect: (job: AdminJob) => void;
}) {
  return (
    <TableRow
      className="cursor-pointer transition-colors hover:bg-muted/50"
      onClick={() => onSelect(job)}
    >
      <TableCell className="min-w-52">
        <p className="font-medium text-foreground hover:underline">{job.title}</p>
        <p className="mt-1 max-w-xs truncate text-sm text-muted-foreground">
          {job.short_description}
        </p>
      </TableCell>
      <TableCell className="min-w-48">
        <p>{job.location}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {job.start_date} – {job.end_date}
        </p>
      </TableCell>
      <TableCell className="min-w-40">
        <div className="flex flex-wrap gap-1">
          {job.category_names.map((name, index) => (
            <Badge key={`${job.id}-${name}-${index}`} variant="outline">
              {name}
            </Badge>
          ))}
        </div>
      </TableCell>
      <TableCell>
        <StatusBadge status={job.status} />
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {job.current_applied_count} / {job.available_slots}
      </TableCell>
      <TableCell>{job.current_applied_count}</TableCell>
      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onSelect(job)}
          >
            <Eye className="size-4" />
            <span className="sr-only sm:not-sr-only sm:ml-1">View</span>
          </Button>
          <JobStatusAction job={job} busy={busy} onChange={onChange} />
        </div>
      </TableCell>
    </TableRow>
  );
}

function JobDetailDialog({
  job,
  onClose,
  busy,
  onStatusChange,
}: {
  job: AdminJob | null;
  onClose: () => void;
  busy: boolean;
  onStatusChange: (jobId: string, status: "open" | "closed") => void;
}) {
  if (!job) return null;

  return (
    <Dialog open={Boolean(job)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <StatusBadge status={job.status} />
            <span className="text-xs text-muted-foreground">ID: {job.id.slice(0, 8)}</span>
          </div>
          <DialogTitle className="text-xl font-bold">{job.title}</DialogTitle>
          <DialogDescription>{job.short_description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2 text-sm">
          <div className="grid gap-3 rounded-md border bg-muted/30 p-3 sm:grid-cols-2">
            <div className="flex items-center gap-2">
              <MapPin className="size-4 text-muted-foreground" />
              <span>{job.location}</span>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="size-4 text-muted-foreground" />
              <span>{job.start_date} to {job.end_date}</span>
            </div>
            <div className="flex items-center gap-2">
              <Users className="size-4 text-muted-foreground" />
              <span>Slots: <strong>{job.current_applied_count}</strong> of <strong>{job.available_slots}</strong> filled</span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {job.category_names.map((cat, idx) => (
                <Badge key={idx} variant="secondary" className="text-xs">
                  {cat}
                </Badge>
              ))}
            </div>
          </div>

          <div>
            <h4 className="mb-1 font-semibold text-foreground">Detailed Explanation</h4>
            <div className="rounded-md border bg-background p-3 text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
              {job.details?.job_explanation || "No extended explanation provided."}
            </div>
          </div>

          <div>
            <h4 className="mb-2 font-semibold text-foreground">Contact Information</h4>
            <div className="grid gap-2 rounded-md border p-3 sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <User className="size-4 text-muted-foreground" />
                <span>
                  <strong>Name:</strong> {job.details?.contact_person_name || "—"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="size-4 text-muted-foreground" />
                <span>
                  <strong>Phone:</strong> {job.details?.contact_phone_number || "—"}
                </span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="mb-2 font-semibold text-foreground">
              Assigned Staff ({job.applicants.length})
            </h4>
            {job.applicants.length === 0 ? (
              <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                No staff members have claimed this job yet.
              </p>
            ) : (
              <div className="divide-y rounded-md border">
                {job.applicants.map((staff) => (
                  <div key={staff.staff_id} className="flex items-center justify-between p-2.5">
                    <span className="font-medium">{staff.full_name}</span>
                    <span className="text-xs text-muted-foreground">
                      Applied {new Date(staff.applied_at).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t pt-4">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
          <JobStatusAction
            job={job}
            busy={busy}
            onChange={(jobId, nextStatus) => {
              onStatusChange(jobId, nextStatus);
              onClose();
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

          ))}
        </div>
      </TableCell>
      <TableCell>
        <StatusBadge status={job.status} />
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {job.current_applied_count} / {job.available_slots}
      </TableCell>
      <TableCell>{job.current_applied_count}</TableCell>
      <TableCell className="text-right">
        <JobStatusAction job={job} busy={busy} onChange={onChange} />
      </TableCell>
    </TableRow>
  );
}

function AdminJobsPage() {
  const [selectedJob, setSelectedJob] = useState<AdminJob | null>(null);
  const { data: jobs } = useSuspenseQuery(adminJobsQueryOptions);
  const { data: categories } = useSuspenseQuery(categoriesQueryOptions);
  const { data: locations } = useSuspenseQuery(locationsQueryOptions);
  const queryClient = useQueryClient();
  const saveJob = useServerFn(createJob);
  const changeJobStatus = useServerFn(updateJobStatus);
  const activeCategories = categories.filter((category) => category.is_active);
  const activePanchayaths = locations.panchayaths.filter((panchayath) => panchayath.is_active);
  const [selectedPanchayath, setSelectedPanchayath] = useState(
    () => activePanchayaths[0]?.id ?? "",
  );
  const [selectedWard, setSelectedWard] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [busyJobId, setBusyJobId] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const activeWards = locations.wards.filter(
    (ward) => ward.panchayath_id === selectedPanchayath && ward.is_active,
  );

  async function submitJob(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setNotice("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    const result = jobCreateSchema.safeParse({
      title: String(formData.get("title") ?? ""),
      short_description: String(formData.get("short_description") ?? ""),
      job_explanation: String(formData.get("job_explanation") ?? ""),
      contact_person_name: String(formData.get("contact_person_name") ?? ""),
      contact_phone_number: String(formData.get("contact_phone_number") ?? ""),
      category_ids: selectedCategories,
      start_date: String(formData.get("start_date") ?? ""),
      end_date: String(formData.get("end_date") ?? ""),
      panchayath_id: selectedPanchayath,
      ward_id: selectedWard,
      available_slots: String(formData.get("available_slots") ?? ""),
    });
    if (!result.success) {
      setErrorMessage(result.error.issues[0]?.message ?? "Check the job details and try again.");
      return;
    }

    setBusy(true);
    try {
      await saveJob({ data: result.data });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminJobsQueryOptions.queryKey }),
        queryClient.invalidateQueries({ queryKey: ["backoffice", "dashboard-metrics"] }),
      ]);
      form.reset();
      setSelectedCategories([]);
      setSelectedWard("");
      setNotice("Job created successfully.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not create this job.");
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(jobId: string, status: "open" | "closed") {
    setErrorMessage("");
    setNotice("");
    setBusyJobId(jobId);
    try {
      await changeJobStatus({ data: { job_id: jobId, status } });
      await queryClient.invalidateQueries({ queryKey: adminJobsQueryOptions.queryKey });
      setNotice(status === "closed" ? "Job closed." : "Job reopened.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not update the job status.");
    } finally {
      setBusyJobId("");
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Jobs"
        description="Create local assignments and track staffing progress."
      />

      <section aria-labelledby="create-job-heading" className="mb-10">
        <Card className="rounded-md p-5 shadow-none sm:p-6">
          <div className="mb-5 flex items-start gap-3 border-b pb-4">
            <div className="grid size-10 shrink-0 place-items-center rounded-md bg-muted text-foreground">
              <ClipboardList aria-hidden="true" className="size-5" />
            </div>
            <div>
              <h2 id="create-job-heading" className="text-lg font-semibold">
                Create a job
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Set the assignment, schedule, location, and staffing details.
              </p>
            </div>
          </div>

          <form className="space-y-5" onSubmit={(event) => void submitJob(event)}>
            <div className="grid gap-5 md:grid-cols-2">
              <FormField id="job-title" label="Job title">
                <Input id="job-title" name="title" maxLength={150} required />
              </FormField>
              <FormField id="job-summary" label="Short description">
                <Input id="job-summary" name="short_description" maxLength={500} required />
              </FormField>
            </div>
            <FormField id="job-explanation" label="Detailed explanation">
              <Textarea id="job-explanation" name="job_explanation" maxLength={5000} required />
            </FormField>

            <div className="grid gap-5 md:grid-cols-2">
              <FormField id="contact-name" label="Contact person">
                <Input id="contact-name" name="contact_person_name" maxLength={120} required />
              </FormField>
              <FormField id="contact-phone" label="Contact mobile number">
                <Input
                  id="contact-phone"
                  name="contact_phone_number"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  pattern="[0-9]{10}"
                  required
                />
              </FormField>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Job categories</legend>
              {activeCategories.length ? (
                <div className="grid gap-2 rounded-md border p-3 sm:grid-cols-2 lg:grid-cols-3">
                  {activeCategories.map((category) => (
                    <label
                      key={category.id}
                      className="flex min-h-9 cursor-pointer items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={selectedCategories.includes(category.id)}
                        onCheckedChange={(checked) =>
                          setSelectedCategories((current) =>
                            checked === true
                              ? [...current, category.id]
                              : current.filter((id) => id !== category.id),
                          )
                        }
                      />
                      <span>{category.name}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                  Add an active job category before creating a job.
                </p>
              )}
            </fieldset>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <FormField id="job-start-date" label="Start date">
                <Input id="job-start-date" name="start_date" type="date" required />
              </FormField>
              <FormField id="job-end-date" label="End date">
                <Input id="job-end-date" name="end_date" type="date" required />
              </FormField>
              <FormField id="job-panchayath" label="Panchayath">
                <Select
                  value={selectedPanchayath}
                  onValueChange={(value) => {
                    setSelectedPanchayath(value);
                    setSelectedWard("");
                  }}
                >
                  <SelectTrigger id="job-panchayath" aria-label="Panchayath">
                    <SelectValue placeholder="Choose a panchayath" />
                  </SelectTrigger>
                  <SelectContent>
                    {activePanchayaths.map((panchayath) => (
                      <SelectItem key={panchayath.id} value={panchayath.id}>
                        {panchayath.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="job-ward" label="Ward">
                <Select
                  value={selectedWard}
                  onValueChange={setSelectedWard}
                  disabled={!selectedPanchayath}
                >
                  <SelectTrigger id="job-ward" aria-label="Ward">
                    <SelectValue placeholder="Choose a ward" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeWards.map((ward) => (
                      <SelectItem key={ward.id} value={ward.id}>
                        Ward {ward.ward_number}
                        {ward.ward_name ? ` · ${ward.ward_name}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            <div className="max-w-xs">
              <FormField id="job-slots" label="Available slots">
                <Input
                  id="job-slots"
                  name="available_slots"
                  type="number"
                  min="1"
                  step="1"
                  required
                />
              </FormField>
            </div>

            {errorMessage && <InlineError message={errorMessage} />}
            {notice && (
              <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm">
                {notice}
              </p>
            )}
            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={busy || activeCategories.length === 0 || activeWards.length === 0}
              >
                {busy ? "Creating…" : "Create job"}
              </Button>
            </div>
          </form>
        </Card>
      </section>

      <section aria-labelledby="jobs-list-heading">
        <div className="mb-4 flex flex-col gap-2 border-b pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="jobs-list-heading" className="text-lg font-semibold">
              Manage jobs
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {jobs.length} {jobs.length === 1 ? "job" : "jobs"}
            </p>
          </div>
        </div>
        {errorMessage && (
          <div className="mb-4">
            <InlineError message={errorMessage} />
          </div>
        )}
        {notice && (
          <p role="status" className="mb-4 rounded-md bg-muted px-3 py-2 text-sm">
            {notice}
          </p>
        )}
        {jobs.length === 0 ? (
          <div className="border-y py-10 text-center">
            <p className="font-medium">No jobs yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Jobs you create will appear here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Job</TableHead>
                  <TableHead>Location &amp; dates</TableHead>
                  <TableHead>Categories</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Slots filled</TableHead>
                  <TableHead>Applicants</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobs.map((job) => (
                  <JobRow
                    key={job.id}
                    job={job}
                    busy={busyJobId === job.id}
                    onChange={(jobId, status) => void changeStatus(jobId, status)}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </>
  );
}

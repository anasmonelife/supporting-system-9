import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listStaffJobs, claimJob, updateStaffJobStatus, type StaffJob } from "@/lib/jobs.functions";
import type { StaffWorkStatus } from "@/lib/jobs.types";

import { supabase } from "@/integrations/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Calendar,
  MapPin,
  Phone,
  User,
  CheckCircle2,
  LogOut,
  Loader2,
  RotateCw,
  Clock3,
  FileText,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/staff/")({
  component: StaffDashboardPage,
  head: () => ({
    meta: [
      { title: "Staff Dashboard | Employment Portal" },
      { name: "description", content: "View and claim targeted staff job opportunities." },
      { property: "og:title", content: "Staff Dashboard | Employment Portal" },
      { property: "og:description", content: "View and claim targeted staff job opportunities." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

const WORK_STATUS_CONFIG: Record<
  StaffWorkStatus,
  { label: string; badgeClass: string; icon: string }
> = {
  assigned: {
    label: "Assigned (Not Started)",
    badgeClass: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300",
    icon: "🔵",
  },
  in_progress: {
    label: "In Progress",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300",
    icon: "🟡",
  },
  completed: {
    label: "Completed",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300",
    icon: "🟢",
  },
  unable_to_complete: {
    label: "Unable to Complete",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300",
    icon: "🔴",
  },
};

function ClaimedJobCard({ job }: { job: StaffJob }) {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [workStatus, setWorkStatus] = useState<StaffWorkStatus>(
    job.work_status ?? "assigned",
  );
  const [remarks, setRemarks] = useState(job.remarks ?? "");

  const updateMutation = useMutation({
    mutationFn: () =>
      updateStaffJobStatus({
        data: {
          jobId: job.id,
          workStatus,
          remarks,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["staff-jobs"] });
      toast.success("Job status & remarks updated");
      setDialogOpen(false);
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to update work status");
    },
  });

  const currentStatus = job.work_status ?? "assigned";
  const statusInfo = WORK_STATUS_CONFIG[currentStatus] ?? WORK_STATUS_CONFIG.assigned;

  return (
    <Card className="border-primary/40 bg-card shadow-sm">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base">{job.title}</CardTitle>
          <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600">
            <CheckCircle2 className="h-3 w-3" /> Claimed
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {job.category_names.map((cat) => (
            <Badge key={cat} variant="secondary" className="text-xs">
              {cat}
            </Badge>
          ))}
          <Badge variant="outline" className={`text-xs font-normal ${statusInfo.badgeClass}`}>
            {statusInfo.icon} {statusInfo.label}
          </Badge>
        </div>
        <CardDescription className="pt-2">{job.short_description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span>{job.location}</span>
        </div>
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <Calendar className="h-3.5 w-3.5 shrink-0" />
          <span>
            {job.start_date} to {job.end_date}
          </span>
        </div>

        {/* Remarks display if present */}
        {job.remarks && (
          <div className="rounded-md border border-muted bg-muted/30 p-2.5">
            <div className="flex items-center gap-1.5 font-medium text-foreground">
              <FileText className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Staff Remarks:</span>
            </div>
            <p className="mt-1 whitespace-pre-line text-muted-foreground">{job.remarks}</p>
            {job.status_updated_at && (
              <p className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground/70">
                <Clock3 className="h-3 w-3" />
                Updated: {new Date(job.status_updated_at).toLocaleString()}
              </p>
            )}
          </div>
        )}

        {/* Private Contact Details */}
        {job.details && (
          <div className="space-y-2.5 rounded-md border bg-muted/50 p-3">
            <p className="font-semibold text-foreground">Detailed Instructions &amp; Contact</p>
            <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
              {job.details.job_explanation}
            </p>
            <div className="space-y-1.5 border-t pt-2">
              <div className="flex items-center gap-2">
                <User className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="font-medium">{job.details.contact_person_name}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                <a
                  href={`tel:${job.details.contact_phone_number}`}
                  className="font-medium text-primary hover:underline"
                >
                  {job.details.contact_phone_number}
                </a>
              </div>
            </div>
          </div>
        )}

        {/* Update Status & Remarks Dialog */}
        <div className="pt-2">
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="w-full">
                Update Status &amp; Remarks
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Update Work Status</DialogTitle>
                <DialogDescription>{job.title}</DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2 text-sm">
                <div>
                  <label className="font-medium">Current Status</label>
                  <Select
                    value={workStatus}
                    onValueChange={(val) => setWorkStatus(val as StaffWorkStatus)}
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Select work status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="assigned">🔵 Assigned (Not Started)</SelectItem>
                      <SelectItem value="in_progress">🟡 In Progress</SelectItem>
                      <SelectItem value="completed">🟢 Completed</SelectItem>
                      <SelectItem value="unable_to_complete">🔴 Unable to Complete</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="font-medium">Progress Notes / Remarks</label>
                  <Textarea
                    className="mt-1"
                    rows={4}
                    placeholder="Enter your field notes, completion status, or remarks..."
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Visible to administrators in the job applicant report.
                  </p>
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => updateMutation.mutate()}
                  disabled={updateMutation.isPending}
                >
                  {updateMutation.isPending ? "Saving..." : "Save Updates"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </CardContent>
    </Card>
  );
}

function StaffDashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"available" | "claimed">("available");
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Authenticate staff session
  useEffect(() => {
    async function checkAuth() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        navigate({ to: "/staff/login" });
        return;
      }

      const { data: roleData } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", session.user.id)
        .eq("role", "staff")
        .maybeSingle();

      if (!roleData) {
        await supabase.auth.signOut();
        navigate({ to: "/staff/login" });
        return;
      }

      setCheckingAuth(false);
    }
    checkAuth();
  }, [navigate]);

  const {
    data: jobs = [],
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["staff-jobs"],
    queryFn: () => listStaffJobs(),
    enabled: !checkingAuth,
    staleTime: 10_000,
  });

  const claimMutation = useMutation({
    mutationFn: (jobId: string) => claimJob({ data: { job_id: jobId } }),
    onSuccess: (res: any) => {
      if (res.status === "claimed") {
        toast.success("Job slot claimed! Contact details are revealed below.");
        queryClient.invalidateQueries({ queryKey: ["staff-jobs"] });
        setActiveTab("claimed");
      } else if (res.status === "already_claimed") {
        toast.info("You have already claimed a slot for this job.");
        setActiveTab("claimed");
      } else if (res.status === "full") {
        toast.error("Sorry, all available slots for this job have been filled.");
        queryClient.invalidateQueries({ queryKey: ["staff-jobs"] });
      } else if (res.status === "closed") {
        toast.error("This job is no longer accepting claims.");
        queryClient.invalidateQueries({ queryKey: ["staff-jobs"] });
      } else {
        toast.error(`Unable to claim slot: ${res.status}`);
      }
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to claim job.");
    },
  });

  async function handleSignOut() {
    await supabase.auth.signOut();
    navigate({ to: "/staff/login" });
  }

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="mr-2 h-6 w-6 animate-spin text-muted-foreground" />
        <span className="text-muted-foreground">Verifying staff session...</span>
      </div>
    );
  }

  const availableJobs = jobs.filter((j) => !j.is_claimed && j.status === "open");
  const claimedJobs = jobs.filter((j) => j.is_claimed);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-foreground">Staff Portal</h1>
              <Badge variant="outline" className="text-xs">
                Active Staff
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">View matching jobs and manage your assignments</p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isLoading || isRefetching}
            >
              <RotateCw className={`mr-1.5 h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button variant="ghost" size="sm" onClick={handleSignOut} className="text-muted-foreground">
              <LogOut className="mr-1.5 h-3.5 w-3.5" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as "available" | "claimed")}>
          <TabsList className="grid w-full grid-cols-2 sm:w-80">
            <TabsTrigger value="available">
              Available Jobs ({availableJobs.length})
            </TabsTrigger>
            <TabsTrigger value="claimed">
              My Claimed Jobs ({claimedJobs.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="available" className="space-y-4 pt-4">
            {isLoading ? (
              <div className="flex h-48 items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : availableJobs.length === 0 ? (
              <div className="rounded-lg border bg-card py-12 text-center text-muted-foreground">
                <p className="font-medium">No available jobs matching your category and ward right now.</p>
                <p className="mt-1 text-xs">Check back later or click Refresh above.</p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {availableJobs.map((job) => {
                  const remaining = Math.max(0, job.available_slots - job.current_applied_count);
                  return (
                    <Card key={job.id} className="bg-card shadow-sm">
                      <CardHeader>
                        <div className="flex items-start justify-between gap-2">
                          <CardTitle className="text-base">{job.title}</CardTitle>
                          <Badge variant="secondary" className="text-xs">
                            {remaining} {remaining === 1 ? "slot" : "slots"} left
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {job.category_names.map((cat) => (
                            <Badge key={cat} variant="outline" className="text-xs">
                              {cat}
                            </Badge>
                          ))}
                        </div>
                        <CardDescription className="pt-2">{job.short_description}</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-2 text-xs">
                        <div className="flex items-center gap-1.5 text-muted-foreground">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span>{job.location}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-muted-foreground">
                          <Calendar className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {job.start_date} to {job.end_date}
                          </span>
                        </div>
                      </CardContent>
                      <CardFooter className="pt-0">
                        <Button
                          className="w-full"
                          size="sm"
                          onClick={() => claimMutation.mutate(job.id)}
                          disabled={claimMutation.isPending}
                        >
                          {claimMutation.isPending ? (
                            <>
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                              Claiming...
                            </>
                          ) : (
                            "Claim Job Slot"
                          )}
                        </Button>
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="claimed" className="space-y-4 pt-4">
            {claimedJobs.length === 0 ? (
              <div className="rounded-lg border bg-card py-12 text-center text-muted-foreground">
                <p className="font-medium">You have not claimed any jobs yet.</p>
                <p className="mt-1 text-xs">Switch to the "Available Jobs" tab to claim a position.</p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {claimedJobs.map((job) => (
                  <ClaimedJobCard key={job.id} job={job} />
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listStaffJobs, claimJob } from "@/lib/jobs.functions";
import { supabase } from "@/integrations/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar, MapPin, Phone, User, CheckCircle2, LogOut, Loader2, RotateCw } from "lucide-react";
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

// Inside ClaimedJobCard component:
const [dialogOpen, setDialogOpen] = useState(false);
const [status, setStatus] = useState<StaffWorkStatus>(job.work_status ?? "assigned");
const [remarks, setRemarks] = useState(job.remarks ?? "");

const updateMutation = useMutation({
  mutationFn: () => updateStaffJobStatus({ data: { jobId: job.id, workStatus: status, remarks } }),
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ["staff-jobs"] });
    toast.success("Job status and remarks updated successfully");
    setDialogOpen(false);
  },
  onError: (err: any) => {
    toast.error(err.message || "Failed to update status");
  }
});
const statusBadges: Record<StaffWorkStatus, { label: string; className: string }> = {
  assigned: { label: "Assigned", className: "bg-blue-100 text-blue-800 border-blue-200" },
  in_progress: { label: "In Progress", className: "bg-amber-100 text-amber-800 border-amber-200" },
  completed: { label: "Completed", className: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  unable_to_complete: { label: "Unable to Complete", className: "bg-rose-100 text-rose-800 border-rose-200" },
};
<Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
  <DialogTrigger asChild>
    <Button variant="outline" size="sm" className="mt-3">
      Update Status & Remarks
    </Button>
  </DialogTrigger>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Update Work Status</DialogTitle>
      <DialogDescription>{job.title}</DialogDescription>
    </DialogHeader>
    <div className="space-y-4 py-2">
      <div>
        <label className="text-sm font-medium">Status</label>
        <Select value={status} onValueChange={(val: StaffWorkStatus) => setStatus(val)}>
          <SelectTrigger className="mt-1">
            <SelectValue placeholder="Select status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="in_progress">🟡 In Progress</SelectItem>
            <SelectItem value="completed">🟢 Completed</SelectItem>
            <SelectItem value="unable_to_complete">🔴 Unable to Complete</SelectItem>
            <SelectItem value="assigned">🔵 Assigned (Not Started)</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div>
        <label className="text-sm font-medium">Remarks / Progress Notes</label>
        <Textarea
          className="mt-1"
          rows={3}
          placeholder="E.g., Finished Ward 4 visits, submitted report to coordinator."
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
        />
      </div>
    </div>
    <DialogFooter>
      <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
      <Button onClick={() => updateMutation.mutate()} disabled={updateMutation.isPending}>
        {updateMutation.isPending ? "Saving..." : "Save Status"}
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>

  
  const claimMutation = useMutation({
    mutationFn: (jobId: string) => claimJob({ data: { job_id: jobId } }),
    onSuccess: (res) => {
      if (res.status === "claimed") {
        toast.success("Job slot claimed successfully! Revealed contact details in 'My Claimed Jobs'.");
        queryClient.invalidateQueries({ queryKey: ["staff-jobs"] });
        // Automatically switch tab to reveal the claimed job
        setActiveTab("claimed");
      } else if (res.status === "already_claimed") {
        toast.info("You have already claimed a slot for this job.");
        setActiveTab("claimed");
      } else if (res.status === "full") {
        toast.error("Sorry, all slots for this job have just been filled.");
        queryClient.invalidateQueries({ queryKey: ["staff-jobs"] });
      } else if (res.status === "closed") {
        toast.error("This job is closed and no longer accepting claims.");
        queryClient.invalidateQueries({ queryKey: ["staff-jobs"] });
      } else {
        toast.error(`Unable to claim job: ${res.status}`);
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
              <h1 className="text-lg font-bold">Staff Portal</h1>
              <Badge variant="secondary" className="text-xs">
                Staff
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">Local Opportunities &amp; Assigned Roles</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
              disabled={isRefetching}
              className="gap-1.5"
            >
              <RotateCw className={`h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Button variant="ghost" size="sm" onClick={handleSignOut} className="gap-1.5">
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "available" | "claimed")}>
          <TabsList className="mx-auto grid w-full max-w-md grid-cols-2">
            <TabsTrigger value="available">
              Available Jobs ({availableJobs.length})
            </TabsTrigger>
            <TabsTrigger value="claimed">
              My Claimed Jobs ({claimedJobs.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="available" className="space-y-4 pt-4">
            {isLoading ? (
              <div className="flex justify-center py-12 text-muted-foreground">
                <Loader2 className="mr-2 h-6 w-6 animate-spin" /> Loading matched jobs...
              </div>
            ) : availableJobs.length === 0 ? (
              <div className="rounded-lg border bg-card py-12 text-center text-muted-foreground">
                <p className="font-medium">No open jobs available right now.</p>
                <p className="mt-1 text-xs">New jobs matching your location and role will appear here automatically.</p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {availableJobs.map((job) => {
                  const remaining = Math.max(0, job.available_slots - job.current_applied_count);
                  const isPending = claimMutation.isPending && claimMutation.variables === job.id;

                  return (
                    <Card key={job.id} className="flex flex-col justify-between shadow-sm">
                      <CardHeader>
                        <div className="flex items-start justify-between gap-2">
                          <CardTitle className="text-base">{job.title}</CardTitle>
                          <Badge variant={remaining > 0 ? "outline" : "secondary"}>
                            {remaining} slot{remaining === 1 ? "" : "s"} left
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {job.category_names.map((cat) => (
                            <Badge key={cat} variant="secondary" className="text-xs">
                              {cat}
                            </Badge>
                          ))}
                        </div>
                        <CardDescription className="pt-2">{job.short_description}</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-2 text-xs text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span>{job.location}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {job.start_date} to {job.end_date}
                          </span>
                        </div>
                      </CardContent>
                      <CardFooter className="pt-0">
                        <Button
                          className="w-full"
                          disabled={isPending || remaining === 0}
                          onClick={() => claimMutation.mutate(job.id)}
                        >
                          {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          {remaining === 0 ? "All Slots Filled" : "Claim Job Slot"}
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
                  <Card key={job.id} className="border-primary/40 bg-card shadow-sm">
                    <CardHeader>
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-base">{job.title}</CardTitle>
                        <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600">
                          <CheckCircle2 className="h-3 w-3" /> Claimed
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {job.category_names.map((cat) => (
                          <Badge key={cat} variant="secondary" className="text-xs">
                            {cat}
                          </Badge>
                        ))}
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
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

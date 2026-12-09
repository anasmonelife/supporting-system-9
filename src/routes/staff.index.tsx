import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listStaffJobs, claimJob } from "@/lib/jobs.functions";
import { supabase } from "@/integrations/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar, MapPin, Phone, User, CheckCircle2, LogOut, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/staff/")({
  component: StaffDashboardPage,
  head: () => ({
    meta: [
      { title: "Staff Dashboard | Employment Portal" },
      { name: "description", content: "View and claim targeted job opportunities." },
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
      const { data: { session } } = await supabase.auth.getSession();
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

  const { data: jobs = [], isLoading } = useQuery({
    queryKey: ["staff-jobs"],
    queryFn: () => listStaffJobs(),
    enabled: !checkingAuth,
  });

  const claimMutation = useMutation({
    mutationFn: (jobId: string) => claimJob({ data: { job_id: jobId } }),
    onSuccess: (res) => {
      if (res.status === "claimed") {
        toast.success("Job slot claimed successfully! Check 'My Claimed Jobs' for contact details.");
        queryClient.invalidateQueries({ queryKey: ["staff-jobs"] });
      } else if (res.status === "full") {
        toast.error("Sorry, this job's slots have just been filled.");
      } else {
        toast.error(`Unable to claim: ${res.status}`);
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
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground mr-2" />
        <span className="text-muted-foreground">Verifying session...</span>
      </div>
    );
  }

  const availableJobs = jobs.filter((j) => !j.is_claimed && j.status === "open");
  const claimedJobs = jobs.filter((j) => j.is_claimed);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold">Staff Portal</h1>
            <p className="text-xs text-muted-foreground">Assigned Location & Category Opportunities</p>
          </div>
          <Button variant="ghost" size="sm" onClick={handleSignOut} className="gap-2">
            <LogOut className="h-4 w-4" /> Sign Out
          </Button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 md:p-6 space-y-6">
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)}>
          <TabsList className="grid grid-cols-2 w-full max-w-md mx-auto">
            <TabsTrigger value="available">
              Available Jobs ({availableJobs.length})
            </TabsTrigger>
            <TabsTrigger value="claimed">
              My Claimed Jobs ({claimedJobs.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="available" className="space-y-4 pt-4">
            {isLoading ? (
              <div className="py-12 flex justify-center text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading matched jobs...
              </div>
            ) : availableJobs.length === 0 ? (
              <div className="text-center py-12 border rounded-lg bg-card text-muted-foreground">
                <p className="font-medium">No open jobs available for your category and ward right now.</p>
                <p className="text-xs mt-1">Check back later when new positions are posted.</p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {availableJobs.map((job) => {
                  const remaining = job.available_slots - job.current_applied_count;
                  return (
                    <Card key={job.id} className="flex flex-col justify-between">
                      <CardHeader>
                        <div className="flex justify-between items-start gap-2">
                          <CardTitle className="text-base">{job.title}</CardTitle>
                          <Badge variant="outline">{remaining} slot{remaining > 1 ? "s" : ""} left</Badge>
                        </div>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {job.category_names.map((cat) => (
                            <Badge key={cat} variant="secondary" className="text-xs">{cat}</Badge>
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
                          <span>{job.start_date} to {job.end_date}</span>
                        </div>
                      </CardContent>
                      <CardFooter className="pt-0">
                        <Button
                          className="w-full"
                          disabled={claimMutation.isPending}
                          onClick={() => claimMutation.mutate(job.id)}
                        >
                          {claimMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Interested (Claim Slot)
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
              <div className="text-center py-12 border rounded-lg bg-card text-muted-foreground">
                <p className="font-medium">You haven't claimed any jobs yet.</p>
                <p className="text-xs mt-1">Browse the "Available Jobs" tab to express interest.</p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {claimedJobs.map((job) => (
                  <Card key={job.id} className="border-primary/40 bg-card">
                    <CardHeader>
                      <div className="flex justify-between items-start gap-2">
                        <CardTitle className="text-base">{job.title}</CardTitle>
                        <Badge className="bg-emerald-600 gap-1 text-white">
                          <CheckCircle2 className="h-3 w-3" /> Claimed
                        </Badge>
                      </div>
                      <CardDescription>{job.short_description}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 text-xs">
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span>{job.location}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <Calendar className="h-3.5 w-3.5 shrink-0" />
                        <span>{job.start_date} to {job.end_date}</span>
                      </div>

                      {job.details && (
                        <div className="p-3 bg-muted/60 rounded-md space-y-2 border">
                          <p className="font-medium text-foreground">Job Details & Contact</p>
                          <p className="text-muted-foreground text-xs whitespace-pre-line">
                            {job.details.job_explanation}
                          </p>
                          <div className="pt-1 border-t space-y-1">
                            <div className="flex items-center gap-2">
                              <User className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>{job.details.contact_person_name}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                              <a href={`tel:${job.details.contact_phone_number}`} className="underline font-medium">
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

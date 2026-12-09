import { useState, type FormEvent } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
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
import { useServerFn } from "@tanstack/react-start";

import { AdminPageHeader, FormField, InlineError } from "@/components/admin/admin-shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
    <Badge
      variant={
        status === "open"

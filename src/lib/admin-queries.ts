import { queryOptions } from "@tanstack/react-query";

import {
  getCurrentUserAccess,
  getDashboardMetrics,
  listAdminAccounts,
  listStaffDirectory,
} from "@/lib/backoffice.functions";
import { listAdminJobs } from "@/lib/jobs.functions";

export const currentUserAccessQueryOptions = queryOptions({
  queryKey: ["backoffice", "access"],
  staleTime: 5 * 60 * 1000,
  queryFn: () => getCurrentUserAccess(),
});

export const dashboardMetricsQueryOptions = queryOptions({
  queryKey: ["backoffice", "dashboard-metrics"],
  staleTime: 15_000,
  queryFn: () => getDashboardMetrics(),
});

export const staffDirectoryQueryOptions = queryOptions({
  queryKey: ["backoffice", "staff"],
  staleTime: 30_000,
  queryFn: () => listStaffDirectory(),
});

export const adminAccountsQueryOptions = queryOptions({
  queryKey: ["backoffice", "administrators"],
  staleTime: 30_000,
  queryFn: () => listAdminAccounts(),
});

export const adminJobsQueryOptions = queryOptions({
  queryKey: ["backoffice", "jobs"],
  staleTime: 30_000,
  queryFn: () => listAdminJobs(),
});

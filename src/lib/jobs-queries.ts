import { queryOptions } from "@tanstack/react-query";

import { listStaffJobs } from "@/lib/jobs.functions";

export const staffJobsQueryOptions = queryOptions({
  queryKey: ["staff", "jobs"],
  queryFn: () => listStaffJobs(),
});
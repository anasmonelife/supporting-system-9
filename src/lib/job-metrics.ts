import type { JobStatus } from "./jobs.types";

const DAY_MS = 24 * 60 * 60 * 1000;

export type JobPerformanceRecord = {
  created_at: string;
  completed_at: string | null;
  end_date: string;
  status: JobStatus;
  available_slots: number;
  current_applied_count: number;
  applicants: ReadonlyArray<{ applied_at: string }>;
};

export type ScheduleHealth = {
  kind: "early" | "on-time" | "late" | "overdue" | "remaining" | "closed" | "unknown";
  label: string;
};

export type JobPerformanceSummary = {
  averageClaimDurationMs: number | null;
  earlyCompletionRate: number | null;
  earlyCompletedJobs: number;
  completedJobs: number;
  filledSlots: number;
  totalSlots: number;
  slotFillRate: number | null;
  overdueJobs: number;
};

function dateToDay(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) {
    return null;
  }
  return Math.floor(timestamp / DAY_MS);
}

function timestampToDay(value: string | null): number | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? dateToDay(new Date(timestamp).toISOString().slice(0, 10)) : null;
}

export function getFirstClaimDurationMs(job: JobPerformanceRecord): number | null {
  const createdAt = Date.parse(job.created_at);
  if (!Number.isFinite(createdAt)) return null;

  const firstClaimAt = job.applicants
    .map((applicant) => Date.parse(applicant.applied_at))
    .filter(Number.isFinite)
    .reduce<number | null>((earliest, timestamp) => {
      if (earliest === null || timestamp < earliest) return timestamp;
      return earliest;
    }, null);

  return firstClaimAt === null ? null : Math.max(0, firstClaimAt - createdAt);
}

export function formatDuration(durationMs: number): string {
  if (!Number.isFinite(durationMs) || durationMs < 0) return "—";

  const totalMinutes = Math.floor(durationMs / 60_000);
  if (totalMinutes < 1) return "under 1 min";
  if (totalMinutes < 60) return `${totalMinutes}m`;

  const totalHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (totalHours < 24) return minutes ? `${totalHours}h ${minutes}m` : `${totalHours}h`;

  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours ? `${days}d ${hours}h` : `${days}d`;
}

function dayCountLabel(count: number, unit: "day" | "days"): string {
  return `${count} ${count === 1 ? "day" : unit}`;
}

export function getScheduleHealth(
  job: Pick<JobPerformanceRecord, "status" | "end_date" | "completed_at">,
  now: Date = new Date(),
): ScheduleHealth {
  if (job.status === "completed") {
    const completedDay = timestampToDay(job.completed_at);
    const deadlineDay = dateToDay(job.end_date);
    if (completedDay === null || deadlineDay === null) {
      return { kind: "unknown", label: "Completion time unavailable" };
    }

    const daysEarly = deadlineDay - completedDay;
    if (daysEarly > 0) {
      return { kind: "early", label: `Done ${dayCountLabel(daysEarly, "days")} early` };
    }
    if (daysEarly === 0) return { kind: "on-time", label: "Completed on time" };
    return { kind: "late", label: `Completed ${dayCountLabel(Math.abs(daysEarly), "days")} late` };
  }

  if (job.status === "closed") return { kind: "closed", label: "Closed" };

  const deadlineDay = dateToDay(job.end_date);
  const todayDay = dateToDay(now.toISOString().slice(0, 10));
  if (deadlineDay === null || todayDay === null) return { kind: "unknown", label: "Schedule unavailable" };

  if (deadlineDay < todayDay) {
    return { kind: "overdue", label: `Overdue by ${dayCountLabel(todayDay - deadlineDay, "days")}` };
  }
  if (deadlineDay === todayDay) return { kind: "remaining", label: "Due today" };
  return { kind: "remaining", label: `${dayCountLabel(deadlineDay - todayDay, "days")} left` };
}

export function formatTimestampUtc(value: string): string {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "Time unavailable";
  const iso = new Date(timestamp).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC`;
}

export function getJobPerformanceSummary(
  jobs: readonly JobPerformanceRecord[],
  now: Date = new Date(),
): JobPerformanceSummary {
  const claimDurations = jobs
    .map(getFirstClaimDurationMs)
    .filter((duration): duration is number => duration !== null);
  const completed = jobs.filter(
    (job) => job.status === "completed" && timestampToDay(job.completed_at) !== null,
  );
  const earlyCompletedJobs = completed.filter((job) => {
    const completedDay = timestampToDay(job.completed_at);
    const deadlineDay = dateToDay(job.end_date);
    return completedDay !== null && deadlineDay !== null && completedDay < deadlineDay;
  }).length;
  const totalSlots = jobs.reduce((total, job) => total + Math.max(0, job.available_slots), 0);
  const filledSlots = jobs.reduce(
    (total, job) =>
      total + Math.min(Math.max(0, job.current_applied_count), Math.max(0, job.available_slots)),
    0,
  );
  const todayDay = dateToDay(now.toISOString().slice(0, 10));
  const overdueJobs = jobs.filter((job) => {
    const deadlineDay = dateToDay(job.end_date);
    return (
      (job.status === "open" || job.status === "locked") &&
      deadlineDay !== null &&
      todayDay !== null &&
      deadlineDay < todayDay
    );
  }).length;

  return {
    averageClaimDurationMs:
      claimDurations.length > 0
        ? claimDurations.reduce((total, duration) => total + duration, 0) / claimDurations.length
        : null,
    earlyCompletionRate: completed.length > 0 ? earlyCompletedJobs / completed.length : null,
    earlyCompletedJobs,
    completedJobs: completed.length,
    filledSlots,
    totalSlots,
    slotFillRate: totalSlots > 0 ? filledSlots / totalSlots : null,
    overdueJobs,
  };
}
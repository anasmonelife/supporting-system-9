import { describe, expect, it } from "vitest";

import {
  formatDuration,
  getFirstClaimDurationMs,
  getJobPerformanceSummary,
  getScheduleHealth,
  type JobPerformanceRecord,
} from "./job-metrics";

const makeJob = (overrides: Partial<JobPerformanceRecord> = {}): JobPerformanceRecord => ({
  created_at: "2026-12-01T10:00:00.000Z",
  completed_at: null,
  end_date: "2026-12-11",
  status: "open",
  available_slots: 1,
  current_applied_count: 0,
  applicants: [],
  ...overrides,
});

describe("job performance metrics", () => {
  it("measures claim speed from posting to the earliest application", () => {
    const job = makeJob({
      applicants: [
        { applied_at: "2026-12-01T10:30:00.000Z" },
        { applied_at: "2026-12-01T10:18:00.000Z" },
      ],
    });

    expect(getFirstClaimDurationMs(job)).toBe(18 * 60_000);
    expect(formatDuration(getFirstClaimDurationMs(job) ?? 0)).toBe("18m");
  });

  it("counts completion on the end date as on time, not early", () => {
    const job = makeJob({
      status: "completed",
      completed_at: "2026-12-11T18:20:00.000Z",
    });

    expect(getScheduleHealth(job).kind).toBe("on-time");
    expect(getScheduleHealth(job).label).toBe("Completed on time");
  });

  it("reports early and late completions by calendar day", () => {
    const early = makeJob({ status: "completed", completed_at: "2026-12-09T16:40:00.000Z" });
    const late = makeJob({ status: "completed", completed_at: "2026-12-12T08:10:00.000Z" });

    expect(getScheduleHealth(early).label).toBe("Done 2 days early");
    expect(getScheduleHealth(late).label).toBe("Completed 1 day late");
  });

  it("summarizes early completion rate and filled-slot rate", () => {
    const early = makeJob({
      status: "completed",
      completed_at: "2026-12-10T11:00:00.000Z",
      available_slots: 2,
      current_applied_count: 2,
    });
    const onTime = makeJob({
      status: "completed",
      completed_at: "2026-12-11T11:00:00.000Z",
      available_slots: 3,
      current_applied_count: 1,
    });

    const summary = getJobPerformanceSummary([early, onTime], new Date("2026-12-12T12:00:00.000Z"));

    expect(summary.earlyCompletionRate).toBe(0.5);
    expect(summary.earlyCompletedJobs).toBe(1);
    expect(summary.completedJobs).toBe(2);
    expect(summary.slotFillRate).toBe(0.6);
    expect(summary.filledSlots).toBe(3);
    expect(summary.totalSlots).toBe(5);
  });

  it("flags open or locked jobs past their end date", () => {
    const overdue = makeJob({ end_date: "2026-12-10", status: "locked" });

    expect(getScheduleHealth(overdue, new Date("2026-12-12T12:00:00.000Z")).label).toBe(
      "Overdue by 2 days",
    );
    expect(getJobPerformanceSummary([overdue], new Date("2026-12-12T12:00:00.000Z")).overdueJobs).toBe(1);
  });
});
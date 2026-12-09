export function getRemainingSlots(availableSlots: number, appliedCount: number): number {
  return Math.max(0, availableSlots - appliedCount);
}

export function hasOpenSlot(availableSlots: number, appliedCount: number): boolean {
  return appliedCount < availableSlots;
}

export type JobClaimResult = "claimed" | "already_claimed" | "closed" | "full";

export function parseJobClaimResult(value: string): JobClaimResult | "unknown" {
  switch (value) {
    case "claimed":
    case "already_claimed":
    case "closed":
    case "full":
      return value;
    default:
      return "unknown";
  }
}
export function getRemainingSlots(availableSlots: number, appliedCount: number): number {
  return Math.max(0, availableSlots - appliedCount);
}

export function hasOpenSlot(availableSlots: number, appliedCount: number): boolean {
  return appliedCount < availableSlots;
}
/**
 * IST helpers. The business day changes at 03:00 AM IST, so timestamps between
 * midnight and 3 AM still belong to the previous business date.
 */
const IST_OFFSET_MINUTES = 330;
const CUTOFF_MINUTES = 180;

export function istDateKey(at: Date = new Date()): string {
  const shifted = new Date(at.getTime() + (IST_OFFSET_MINUTES - CUTOFF_MINUTES) * 60_000);
  return shifted.toISOString().slice(0, 10);
}

export function addDaysIst(dateIst: string, days: number): string {
  const [year, month, day] = dateIst.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function istIso(at: Date = new Date()): string {
  const shifted = new Date(at.getTime() + IST_OFFSET_MINUTES * 60_000);
  return shifted.toISOString().replace('Z', '+05:30');
}

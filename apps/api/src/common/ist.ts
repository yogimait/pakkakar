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

/** UTC instant of the 03:00 IST cutoff that closes the given business date. */
export function businessDayCutoffUtc(dateIst: string): string {
  const nextDay = addDaysIst(dateIst, 1);
  return new Date(`${nextDay}T03:00:00.000+05:30`).toISOString();
}

export function todayCutoffIso(at: Date = new Date()): string {
  return businessDayCutoffUtc(istDateKey(at));
}

export function daysBetweenIst(fromDateIst: string, toDateIst: string): number {
  const from = Date.parse(`${fromDateIst}T00:00:00.000Z`);
  const to = Date.parse(`${toDateIst}T00:00:00.000Z`);
  return Math.round((to - from) / 86_400_000);
}

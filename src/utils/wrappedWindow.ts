/**
 * Single Source of Truth for "Your Àjọṣe Wrapped" Availability Window.
 *
 * Rule:
 * - Launches starting next year: December 2027 (WRAPPED_START_YEAR = 2027).
 * - Visible strictly in December (Dec 1, 00:00 WAT – Dec 31, 23:59 WAT).
 * - Repeats automatically every December thereafter (2027, 2028, 2029, ...).
 * - Always evaluated in Africa/Lagos (WAT, UTC+1) timezone.
 */

export const WRAPPED_START_YEAR = 2027;
export const WRAPPED_MONTH = 12; // December

export interface WrappedAvailability {
  /** True strictly during Dec 1–31 WAT starting WRAPPED_START_YEAR (2027+). */
  isLiveWindow: boolean;
  /** Current calendar year in Africa/Lagos timezone. */
  lagosYear: number;
  /** Current calendar month (1–12) in Africa/Lagos timezone. */
  lagosMonth: number;
  /** Current calendar day (1–31) in Africa/Lagos timezone. */
  lagosDay: number;
  /** The edition year to display when live (or the active/upcoming year). */
  editionYear: number;
  /** Human label for next launch window, e.g. "December 2027". */
  nextLaunchLabel: string;
}

export function getWrappedAvailability(now: Date = new Date()): WrappedAvailability {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);

  const lagosYear = Number(parts.find((p) => p.type === "year")?.value || now.getUTCFullYear());
  const lagosMonth = Number(parts.find((p) => p.type === "month")?.value || now.getUTCMonth() + 1);
  const lagosDay = Number(parts.find((p) => p.type === "day")?.value || now.getUTCDate());

  const isLiveWindow = lagosYear >= WRAPPED_START_YEAR && lagosMonth === WRAPPED_MONTH;

  let nextLaunchYear = Math.max(lagosYear, WRAPPED_START_YEAR);
  if (lagosYear >= WRAPPED_START_YEAR && lagosMonth === WRAPPED_MONTH) {
    nextLaunchYear = lagosYear;
  }

  return {
    isLiveWindow,
    lagosYear,
    lagosMonth,
    lagosDay,
    editionYear: isLiveWindow ? lagosYear : Math.max(lagosYear, WRAPPED_START_YEAR),
    nextLaunchLabel: `December ${nextLaunchYear}`,
  };
}

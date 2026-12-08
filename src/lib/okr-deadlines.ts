import { addMonths, addDays, differenceInDays, startOfDay } from "date-fns";

export interface OkrDeadlineInfo {
  /** OKR start date */
  okrStartDate: Date;
  /** Meeting must occur by this date (start + 2 months) */
  deadlineDate: Date;
  /** Scheduling opens regardless of task completion (deadline - 15 days = 45 days in) */
  schedulingOpensDate: Date;
  /** System auto-books if client hasn't acted (schedulingOpens + 7 days = 52 days in) */
  autoScheduleDate: Date;
  /** Days since OKR started */
  daysIntoOkr: number;
  /** Days until the 2-month deadline */
  daysUntilDeadline: number;
  /** Days until auto-scheduling kicks in (0 if already past) */
  daysUntilAutoSchedule: number;
  /** True when 45+ days have passed — scheduling should be available even if tasks incomplete */
  isInDeadlineWindow: boolean;
  /** True when 52+ days have passed — system should auto-book */
  isPastAutoScheduleThreshold: boolean;
}

/**
 * Given an OKR start date, compute all deadline-related dates and flags.
 * Returns null if no start date provided.
 */
export function computeOkrDeadlines(okrStartDate: Date | null | undefined): OkrDeadlineInfo | null {
  if (!okrStartDate) return null;

  const now = startOfDay(new Date());
  const start = startOfDay(okrStartDate);
  const deadlineDate = addMonths(start, 2);
  const schedulingOpensDate = addDays(deadlineDate, -15); // 45 days into OKR
  const autoScheduleDate = addDays(schedulingOpensDate, 7); // 52 days into OKR

  const daysIntoOkr = differenceInDays(now, start);
  const daysUntilDeadline = differenceInDays(deadlineDate, now);
  const daysUntilAutoSchedule = Math.max(0, differenceInDays(autoScheduleDate, now));

  return {
    okrStartDate: start,
    deadlineDate,
    schedulingOpensDate,
    autoScheduleDate,
    daysIntoOkr,
    daysUntilDeadline,
    daysUntilAutoSchedule,
    isInDeadlineWindow: daysIntoOkr >= 45,
    isPastAutoScheduleThreshold: daysIntoOkr >= 52,
  };
}

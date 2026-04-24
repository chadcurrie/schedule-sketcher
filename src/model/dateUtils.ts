import {
  differenceInCalendarDays,
  addDays,
  isWeekend,
  format,
  startOfDay,
  isToday,
} from 'date-fns'

/** Date at pixel position x (left edge of that day's column). */
export function xToDate(x: number, startDate: Date, dayWidth: number): Date {
  const days = Math.round(x / dayWidth)
  return startOfDay(addDays(startDate, days))
}

/** Pixel x of the left edge of a day's column. */
export function dateToX(date: Date, startDate: Date, dayWidth: number): number {
  return differenceInCalendarDays(date, startDate) * dayWidth
}

/**
 * Bar pixel width for an activity with inclusive endDate.
 * = (days covered) * dayWidth
 */
export function activityWidth(startDate: Date, endDate: Date, dayWidth: number): number {
  return (differenceInCalendarDays(endDate, startDate) + 1) * dayWidth
}

/** Calendar days between start and end (inclusive). */
export function calendarDays(start: Date, end: Date): number {
  return differenceInCalendarDays(end, start) + 1
}

/** Work days between start and end (inclusive), excluding weekends and any holidays. */
export function workDays(start: Date, end: Date, holidays: Date[] = []): number {
  const holidaySet = new Set(holidays.map(d => format(d, 'yyyy-MM-dd')))
  let count = 0
  let current = startOfDay(start)
  const last = startOfDay(end)
  while (current <= last) {
    if (!isWeekend(current) && !holidaySet.has(format(current, 'yyyy-MM-dd'))) {
      count++
    }
    current = addDays(current, 1)
  }
  return count
}

export { isToday, isWeekend, format, addDays }

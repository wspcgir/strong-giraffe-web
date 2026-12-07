import { intensityColorClass } from './intensity'
import type { SetSummary } from './types'

export interface BarSeriesPoint {
  label: string
  height: number
  colorClass: string
}

function formatMonthDay(d: Date): string {
  return `${d.getMonth() + 1}/${d.getDate()}`
}

function daysBetweenLocalDates(a: Date, b: Date): number {
  const aUTC = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
  const bUTC = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
  return Math.round((bUTC - aUTC) / 86400000)
}

function addDays(d: Date, days: number): Date {
  const copy = new Date(d)
  copy.setDate(copy.getDate() + days)
  return copy
}

/**
 * Ports `seriesFromPreviousSets` from the native app's EditSetPage.kt
 * as-written, including an apparent quirk rather than silently fixing
 * it during the port: `previousSetsDesc` is newest-first (as every
 * backend endpoint returns it); for each (curr, next) pair — next being
 * the chronologically-preceding set — the gap-filling loop always
 * inserts a zero-height "bar-gap" bar landing exactly on next's own
 * date, in addition to next's real bar that appears when it becomes
 * "curr" in the following iteration. On consecutive-day sets this
 * produces two adjacent same-labeled bars (one zero, one real). Noted,
 * not corrected — see the task log for this screen.
 */
export function seriesFromPreviousSets(previousSetsDesc: SetSummary[], byVolume: boolean): BarSeriesPoint[] {
  const series: BarSeriesPoint[] = []
  for (let i = 0; i < previousSetsDesc.length - 1; i++) {
    const curr = previousSetsDesc[i]
    const next = previousSetsDesc[i + 1]
    const currDate = new Date(curr.time)
    const nextDate = new Date(next.time)
    const breakDays = daysBetweenLocalDates(nextDate, currDate)

    series.push({
      label: formatMonthDay(currDate),
      height: byVolume ? curr.weight * curr.reps : curr.weight,
      colorClass: intensityColorClass(curr.intensity),
    })
    for (let g = 1; g <= breakDays; g++) {
      series.push({ label: formatMonthDay(addDays(currDate, -g)), height: 0, colorClass: 'bar-gap' })
    }
  }
  return series.slice(0, 50)
}

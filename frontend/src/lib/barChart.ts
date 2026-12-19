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
 * Ports `seriesFromPreviousSets` from the native app's EditSetPage.kt,
 * with deviations in how the gap between sets is filled (the native
 * version fills one zero-height bar per calendar day and lets the
 * chart scroll arbitrarily wide — not workable for a fixed-width web
 * layout):
 *
 * - The native version's filler loop always lands a bar exactly on
 *   next's own date, duplicating next's real bar that appears when it
 *   becomes "curr" in the following iteration. Here that duplicate is
 *   dropped — fillers only land strictly between curr's and next's
 *   dates — so consecutive-day sets render back-to-back with no empty
 *   bar in between.
 * - The gap is capped at `MAX_GAP_BARS` evenly-spaced filler bars
 *   regardless of how many days it spans, so a long layoff doesn't
 *   force a long horizontal scroll. This makes the filler spacing
 *   self-scale — daily for short gaps, weekly/monthly/etc. for longer
 *   ones — without hardcoding units.
 * - The overall bar count is also capped at `maxBars` (real bars and
 *   filler bars together, caller-supplied based on how many columns
 *   the chart's container can actually fit) and the chart renders
 *   those into flexible-width columns, so the plot always fits its
 *   container with no scrollbar.
 */
const MAX_GAP_BARS = 6
export const DEFAULT_MAX_BARS = 24

export function seriesFromPreviousSets(
  previousSetsDesc: SetSummary[],
  byVolume: boolean,
  maxBars: number = DEFAULT_MAX_BARS,
): BarSeriesPoint[] {
  const series: BarSeriesPoint[] = []
  for (let i = 0; i < previousSetsDesc.length - 1 && series.length < maxBars; i++) {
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
    const gapBars = Math.min(breakDays, MAX_GAP_BARS, Math.max(0, maxBars - series.length))
    for (let g = 1; g < gapBars; g++) {
      const dayOffset = Math.round((breakDays * g) / gapBars)
      series.push({ label: formatMonthDay(addDays(currDate, -dayOffset)), height: 0, colorClass: 'bar-gap' })
    }
  }
  return series.slice(0, maxBars)
}

import type { INTENSITY_COLORS } from './intensity'
import type { SetSummary } from './types'

type IntensityColor = (typeof INTENSITY_COLORS)[number]

/**
 * Groups by consecutive runs of equal key — assumes pre-sorted input,
 * same semantics as the native app's `Group.fromList` (see
 * docs/specs/0001-domain-model.md). Not a general group-by: two runs
 * with the same key but separated by a different key stay separate.
 */
export function consecutiveGroups<T>(items: T[], keyFn: (item: T) => string): T[][] {
  const groups: T[][] = []
  let currentKey: string | undefined
  for (const item of items) {
    const key = keyFn(item)
    if (groups.length > 0 && key === currentKey) {
      groups[groups.length - 1].push(item)
    } else {
      groups.push([item])
      currentKey = key
    }
  }
  return groups
}

export function localDateKeyFromDate(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

function localDateKey(iso: string): string {
  return localDateKeyFromDate(new Date(iso))
}

/**
 * A day's color on the training calendar, driven by the mix of intensities
 * logged that day. Rules apply in order, short-circuiting on the first
 * match: any Pain set -> red; more than a third Early Failure -> orange;
 * more than half Normal -> green; any Easy (blue) set -> blue; else grey.
 */
function dayIntensityColor(daySets: SetSummary[]): IntensityColor {
  if (daySets.some((s) => s.intensity === 4)) return 'red'
  const earlyFailureCount = daySets.filter((s) => s.intensity === 3).length
  if (earlyFailureCount > daySets.length / 3) return 'orange'
  const normalCount = daySets.filter((s) => s.intensity === 2).length
  if (normalCount > daySets.length / 2) return 'green'
  if (daySets.some((s) => s.intensity === 1)) return 'blue'
  return 'grey'
}

export function trainingDayColors(sets: SetSummary[]): Map<string, IntensityColor> {
  const byDay = new Map<string, SetSummary[]>()
  for (const s of sets) {
    const key = localDateKey(s.time)
    const daySets = byDay.get(key)
    if (daySets) {
      daySets.push(s)
    } else {
      byDay.set(key, [s])
    }
  }
  return new Map([...byDay].map(([key, daySets]) => [key, dayIntensityColor(daySets)]))
}

function exerciseVariationKey(s: SetSummary): string {
  return s.exercise_id + (s.variation_id ?? '')
}

export interface DayGroup {
  dateKey: string
  date: Date
  groups: SetSummary[][]
}

/**
 * Sets grouped by local calendar date, then by exercise+variation within
 * that date — the Sets list / previous-sets-lookback shape. Mirrors
 * `SetSummary.groupSetsByDateAndExercise` exactly (assumes `sets` is
 * already sorted newest-first, as every backend endpoint returns it).
 */
export function groupSetsByDayThenExercise(sets: SetSummary[]): DayGroup[] {
  const dayGroups = consecutiveGroups(sets, (s) => localDateKey(s.time))
  return dayGroups.map((daySets) => ({
    dateKey: localDateKey(daySets[0].time),
    date: new Date(daySets[0].time),
    groups: consecutiveGroups(daySets, exerciseVariationKey),
  }))
}

export function formatDateHeading(d: Date): string {
  return d.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

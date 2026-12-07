import type { SetSummary } from './types'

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

function localDateKey(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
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

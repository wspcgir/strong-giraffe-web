/**
 * Mirrors the native app's `overloadIndicator`/percent-complete logic
 * exactly — see docs/specs/0003-functional-requirements.md ("Muscles
 * list"). Not reinvented, ported.
 */
export type OverloadColor = 'grey' | 'blue' | 'green' | 'orange'

export function overloadColor(thisWeek: number, lastWeek: number): OverloadColor {
  if (thisWeek < lastWeek) {
    return thisWeek < lastWeek / 2 ? 'grey' : 'blue'
  }
  if (thisWeek === lastWeek) {
    return 'green'
  }
  return 'orange'
}

export function overloadPercent(thisWeek: number, lastWeek: number): number {
  if (thisWeek < lastWeek && lastWeek > 0) {
    return thisWeek / lastWeek
  }
  return 1
}

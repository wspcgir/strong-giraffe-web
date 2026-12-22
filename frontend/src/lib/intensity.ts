/**
 * Mirrors the native app's Intensity enum exactly — see
 * docs/specs/0001-domain-model.md. Index = stored int value.
 */
export const INTENSITY_LABELS = ['No Activation', 'Easy', 'Normal', 'Early Failure', 'Pain'] as const

export const INTENSITY_COLORS = ['grey', 'blue', 'green', 'orange', 'red'] as const

export type IntensityColor = (typeof INTENSITY_COLORS)[number]

const ESCALATING_COLORS = INTENSITY_COLORS.slice(0, -1) as Exclude<IntensityColor, 'red'>[]

export function intensityLabel(intensity: number): string {
  return INTENSITY_LABELS[intensity] ?? 'Unknown'
}

export function intensityColorClass(intensity: number): string {
  return `intensity-${INTENSITY_COLORS[intensity] ?? 'grey'}`
}

/**
 * Picks the single color that best represents a mix of intensity counts —
 * shared by the training calendar and the per-day muscle breakdown. Red
 * wins outright if present. Otherwise, walking grey < blue < green <
 * orange, each color wins once its count exceeds every more-severe
 * color's count combined; this falls through to orange if none of the
 * lower colors clear that bar, and to grey if every count is zero.
 */
export function dominantColor(counts: Record<IntensityColor, number>): IntensityColor {
  if (counts.red > 0) return 'red'
  for (let i = 0; i < ESCALATING_COLORS.length; i++) {
    const color = ESCALATING_COLORS[i]
    const moreSevereCombined = ESCALATING_COLORS.slice(i + 1).reduce((sum, c) => sum + counts[c], 0)
    if (counts[color] > moreSevereCombined) return color
  }
  return 'grey'
}

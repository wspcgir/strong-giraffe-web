/**
 * Mirrors the native app's Intensity enum exactly — see
 * docs/specs/0001-domain-model.md. Index = stored int value.
 */
export const INTENSITY_LABELS = ['No Activation', 'Easy', 'Normal', 'Early Failure', 'Pain'] as const

export const INTENSITY_COLORS = ['grey', 'blue', 'green', 'orange', 'red'] as const

export function intensityLabel(intensity: number): string {
  return INTENSITY_LABELS[intensity] ?? 'Unknown'
}

export function intensityColorClass(intensity: number): string {
  return `intensity-${INTENSITY_COLORS[intensity] ?? 'grey'}`
}

import type { MuscleWeeklyVolume } from '../lib/types'

/**
 * The second swipe page on the Sets list — each muscle's this-week/
 * last-week set count. A `repeat(auto-fill, minmax(...))` grid rather
 * than a fixed column count, so however many columns fit the available
 * width is however many it uses — 2 on a narrow phone, more on a wider
 * one, without a breakpoint for every case.
 *
 * Each muscle is a toggle button: clicking one selects it (highlighted,
 * the rest dimmed) and filters the calendar above to only that muscle's
 * sets; clicking the selected one again clears the filter.
 */
export function MuscleWeekSummary({
  volumes,
  selectedMuscleId,
  onToggleMuscle,
}: {
  volumes: MuscleWeeklyVolume[]
  selectedMuscleId: string | null
  onToggleMuscle: (muscleId: string) => void
}) {
  return (
    <div className="muscle-week-summary muscle-count-row">
      {volumes.length === 0 ? (
        <p>There's nothing here yet.</p>
      ) : (
        volumes.map((v) => {
          const isSelected = v.muscle_id === selectedMuscleId
          const isDimmed = selectedMuscleId !== null && !isSelected
          return (
            <button
              key={v.muscle_id}
              type="button"
              onClick={() => onToggleMuscle(v.muscle_id)}
              className={[
                'muscle-count-item',
                v.this_week > 0 && v.this_week >= v.last_week ? 'muscle-count-caught-up' : '',
                isSelected ? 'muscle-count-selected' : '',
                isDimmed ? 'muscle-count-dimmed' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <span className="muscle-count-name">{v.name}</span>
              <span className="muscle-count-value">
                {v.this_week}/{v.last_week}
              </span>
            </button>
          )
        })
      )}
    </div>
  )
}

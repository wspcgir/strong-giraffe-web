import type { MuscleWeeklyVolume } from '../lib/types'

/**
 * The second swipe page on the Sets list — each muscle's this-week/
 * last-week set count. A `repeat(auto-fill, minmax(...))` grid rather
 * than a fixed column count, so however many columns fit the available
 * width is however many it uses — 2 on a narrow phone, more on a wider
 * one, without a breakpoint for every case.
 */
export function MuscleWeekSummary({ volumes }: { volumes: MuscleWeeklyVolume[] }) {
  return (
    <div className="muscle-week-summary muscle-count-row">
      {volumes.length === 0 ? (
        <p>There's nothing here yet.</p>
      ) : (
        volumes.map((v) => (
          <span
            key={v.muscle_id}
            className={`muscle-count-item${v.this_week > 0 && v.this_week >= v.last_week ? ' muscle-count-caught-up' : ''}`}
          >
            <span className="muscle-count-name">{v.name}</span>
            <span className="muscle-count-value">
              {v.this_week}/{v.last_week}
            </span>
          </span>
        ))
      )}
    </div>
  )
}

import { localDateKeyFromDate, trainingDayColors } from '../lib/grouping'
import type { SetSummary } from '../lib/types'

const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

function startOfWeek(d: Date): Date {
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  start.setDate(start.getDate() - start.getDay())
  return start
}

/** Fixed 5-week window — the current week at the bottom, 4 previous weeks above it. No navigation. */
export function TrainingCalendar({ sets }: { sets: SetSummary[] }) {
  const today = new Date()
  const todayKey = localDateKeyFromDate(today)
  const dayColors = trainingDayColors(sets)

  const windowStart = startOfWeek(today)
  windowStart.setDate(windowStart.getDate() - 28)

  const days = Array.from({ length: 35 }, (_, i) => {
    const d = new Date(windowStart)
    d.setDate(d.getDate() + i)
    return d
  })

  return (
    <div className="training-calendar">
      <div className="training-calendar-weekdays">
        {WEEKDAY_LABELS.map((label, i) => (
          <span key={i}>{label}</span>
        ))}
      </div>
      <div className="training-calendar-grid">
        {days.map((d) => {
          const key = localDateKeyFromDate(d)
          const color = dayColors.get(key)
          const classes = ['training-calendar-day']
          if (key === todayKey) classes.push('training-calendar-today')
          if (color) classes.push(`intensity-${color}`)
          return (
            <div key={key} className={classes.join(' ')}>
              <span className="training-calendar-daynum">{d.getDate()}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

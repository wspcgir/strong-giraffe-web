import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { Drawer } from '../components/Drawer'
import { TrainingCalendar } from '../components/TrainingCalendar'
import { formatDateHeading, groupSetsByDayThenExercise } from '../lib/grouping'
import { intensityColorClass } from '../lib/intensity'
import type { Exercise, Muscle, SetSummary } from '../lib/types'

/**
 * Exempt from the unified GroupedList pattern — a day-grouped history
 * view, not a flat list of named entities. See
 * docs/specs/0003-functional-requirements.md "Sets list".
 */
export function SetsPage() {
  const navigate = useNavigate()
  const [sets, setSets] = useState<SetSummary[]>([])
  const [muscles, setMuscles] = useState<Muscle[]>([])
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [openVariations, setOpenVariations] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get<SetSummary[]>('/workout_sets'),
      api.get<Muscle[]>('/muscles'),
      api.get<Exercise[]>('/exercises'),
    ]).then(([s, mus, ex]) => {
      setSets(s)
      setMuscles(mus)
      setExercises(ex)
      setLoading(false)
    })
  }, [])

  if (loading) return <div className="page">Loading…</div>
  // Defensive: Home only links here when a muscle AND an exercise exist,
  // but a direct URL visit bypasses that.
  if (muscles.length === 0 || exercises.length === 0) return <Navigate to="/" replace />

  const days = groupSetsByDayThenExercise(sets)

  function toggleVariation(key: string) {
    setOpenVariations((open) => {
      const next = new Set(open)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return (
    <Drawer title="Sets" actionButton={<button onClick={() => navigate('/sets/new')}>+ New Set</button>}>
      <TrainingCalendar sets={sets} />

      {days.length === 0 ? (
        <p>There's nothing here yet.</p>
      ) : (
        days.map((day) => (
          <div key={day.dateKey} className="day-card">
            <h2>{formatDateHeading(day.date)}</h2>
            {day.groups.map((group) => {
              const first = group[0]
              const groupKey = `${day.dateKey}:${first.exercise_id}:${first.variation_id ?? ''}`
              const isOpen = openVariations.has(groupKey)
              return (
                <div key={groupKey} className="exercise-group">
                  <button
                    className="exercise-name-toggle"
                    onClick={() => first.variation_name && toggleVariation(groupKey)}
                  >
                    {first.exercise_name}
                    {first.variation_name && <span className="chevron">{isOpen ? '▲' : '▼'}</span>}
                  </button>
                  {isOpen && first.variation_name && <p className="variation-name">{first.variation_name}</p>}
                  <div className="pill-row">
                    {group.map((s) => (
                      <button
                        key={s.id}
                        className={`pill ${intensityColorClass(s.intensity)}`}
                        onClick={() => navigate(`/sets/${s.id}`)}
                      >
                        {s.reps} | {s.weight}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        ))
      )}

      <p>
        <button className="link-button" onClick={() => navigate('/')}>
          Back
        </button>
      </p>
    </Drawer>
  )
}

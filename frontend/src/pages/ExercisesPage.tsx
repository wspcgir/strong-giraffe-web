import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { Exercise, Muscle } from '../lib/types'

export function ExercisesPage() {
  const navigate = useNavigate()
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [muscles, setMuscles] = useState<Muscle[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([api.get<Exercise[]>('/exercises'), api.get<Muscle[]>('/muscles')]).then(([ex, mus]) => {
      setExercises(ex)
      setMuscles(mus)
      setLoading(false)
    })
  }, [])

  if (loading) return <div className="page">Loading…</div>
  // Defensive: Home only links here when a muscle exists, but a direct
  // URL visit bypasses that — redirect rather than show an in-page
  // "you're missing X" message (see docs/specs/0003-functional-requirements.md).
  if (muscles.length === 0) return <Navigate to="/" replace />

  return (
    <div className="page">
      <h1>Exercises</h1>
      <button onClick={() => navigate('/exercises/new')}>+ Add Exercise</button>
      {exercises.length === 0 ? (
        <p>There's nothing here yet.</p>
      ) : (
        <ul>
          {exercises.map((ex) => (
            <li key={ex.id}>
              <Link to={`/exercises/${ex.id}`}>{ex.name}</Link>
            </li>
          ))}
        </ul>
      )}
      <p>
        <Link to="/">Back</Link>
      </p>
    </div>
  )
}

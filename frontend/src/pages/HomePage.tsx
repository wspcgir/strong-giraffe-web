import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { api } from '../lib/api'
import type { Exercise, Muscle } from '../lib/types'

/**
 * Exercises/Sets links are hidden entirely when their prerequisites
 * don't exist — not shown-then-blocked with an in-page message. See
 * "Required prerequisites" in docs/specs/0003-functional-requirements.md;
 * that in-page-message pattern was the native app's behavior and was
 * explicitly rejected in favor of this one.
 */
export function HomePage() {
  const { user, logout } = useAuth()
  const [muscleCount, setMuscleCount] = useState<number | null>(null)
  const [exerciseCount, setExerciseCount] = useState<number | null>(null)

  useEffect(() => {
    Promise.all([api.get<Muscle[]>('/muscles'), api.get<Exercise[]>('/exercises')]).then(([mus, ex]) => {
      setMuscleCount(mus.length)
      setExerciseCount(ex.length)
    })
  }, [])

  const canShowExercises = (muscleCount ?? 0) > 0
  const canShowSets = canShowExercises && (exerciseCount ?? 0) > 0

  return (
    <div className="page">
      <h1>Strong Giraffe</h1>
      <p>Signed in as {user?.email}</p>
      <nav className="home-nav">
        <Link to="/locations">Locations</Link>
        <Link to="/muscles">Muscles</Link>
        {canShowExercises && <Link to="/exercises">Exercises</Link>}
        {canShowSets && <Link to="/sets">Sets</Link>}
      </nav>
      <button onClick={() => logout()}>Log out</button>
    </div>
  )
}

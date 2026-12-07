import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { GroupedList } from '../components/GroupedList'
import { api } from '../lib/api'
import type { Exercise, Muscle } from '../lib/types'

export function ExercisesPage() {
  const navigate = useNavigate()
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [archived, setArchived] = useState<Exercise[]>([])
  const [showArchived, setShowArchived] = useState(false)
  const [muscles, setMuscles] = useState<Muscle[]>([])
  const [loading, setLoading] = useState(true)

  async function refresh() {
    setLoading(true)
    const [ex, archivedRows, mus] = await Promise.all([
      api.get<Exercise[]>('/exercises'),
      api.get<Exercise[]>('/exercises?archived=true'),
      api.get<Muscle[]>('/muscles'),
    ])
    setExercises(ex)
    setArchived(archivedRows)
    setMuscles(mus)
    setLoading(false)
  }

  useEffect(() => {
    refresh()
  }, [])

  async function handleRestore(ex: Exercise) {
    await api.post(`/exercises/${ex.id}/restore`)
    await refresh()
  }

  if (loading) return <div className="page">Loading…</div>
  // Defensive: Home only links here when a muscle exists, but a direct
  // URL visit bypasses that — redirect rather than show an in-page
  // "you're missing X" message (see docs/specs/0003-functional-requirements.md).
  if (muscles.length === 0) return <Navigate to="/" replace />

  return (
    <GroupedList
      title="Exercises"
      items={exercises}
      displayName={(ex) => ex.name}
      onOpen={(ex) => navigate(`/exercises/${ex.id}`)}
      onCreateNew={() => navigate('/exercises/new')}
      archived={{
        items: archived,
        showing: showArchived,
        onToggle: () => setShowArchived((s) => !s),
        onRestore: handleRestore,
      }}
    />
  )
}

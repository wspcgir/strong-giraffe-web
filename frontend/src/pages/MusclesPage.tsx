import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GroupedList } from '../components/GroupedList'
import { api } from '../lib/api'
import type { Muscle } from '../lib/types'

export function MusclesPage() {
  const navigate = useNavigate()
  const [muscles, setMuscles] = useState<Muscle[]>([])
  const [archived, setArchived] = useState<Muscle[]>([])
  const [showArchived, setShowArchived] = useState(false)
  const [loading, setLoading] = useState(true)

  async function refresh() {
    setLoading(true)
    const [active, archivedRows] = await Promise.all([
      api.get<Muscle[]>('/muscles'),
      api.get<Muscle[]>('/muscles?archived=true'),
    ])
    setMuscles(active)
    setArchived(archivedRows)
    setLoading(false)
  }

  useEffect(() => {
    refresh()
  }, [])

  async function handleRestore(m: Muscle) {
    await api.post(`/muscles/${m.id}/restore`)
    await refresh()
  }

  if (loading) return <div className="page">Loading…</div>

  return (
    <GroupedList
      title="Muscles"
      items={muscles}
      displayName={(m) => m.name}
      onOpen={(m) => navigate(`/muscles/${m.id}`)}
      onCreateNew={() => navigate('/muscles/new')}
      archived={{
        items: archived,
        showing: showArchived,
        onToggle: () => setShowArchived((s) => !s),
        onRestore: handleRestore,
      }}
    />
  )
}

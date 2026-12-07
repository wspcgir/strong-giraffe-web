import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GroupedList } from '../components/GroupedList'
import { api } from '../lib/api'
import type { Location } from '../lib/types'

export function LocationsPage() {
  const navigate = useNavigate()
  const [locations, setLocations] = useState<Location[]>([])
  const [archived, setArchived] = useState<Location[]>([])
  const [showArchived, setShowArchived] = useState(false)
  const [loading, setLoading] = useState(true)

  async function refresh() {
    setLoading(true)
    const [active, archivedRows] = await Promise.all([
      api.get<Location[]>('/locations'),
      api.get<Location[]>('/locations?archived=true'),
    ])
    setLocations(active)
    setArchived(archivedRows)
    setLoading(false)
  }

  useEffect(() => {
    refresh()
  }, [])

  async function handleRestore(loc: Location) {
    await api.post(`/locations/${loc.id}/restore`)
    await refresh()
  }

  if (loading) return <div className="page">Loading…</div>

  return (
    <GroupedList
      title="Locations"
      items={locations}
      displayName={(l) => l.name}
      onOpen={(l) => navigate(`/locations/${l.id}`)}
      onCreateNew={() => navigate('/locations/new')}
      archived={{
        items: archived,
        showing: showArchived,
        onToggle: () => setShowArchived((s) => !s),
        onRestore: handleRestore,
      }}
    />
  )
}

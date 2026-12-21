import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Drawer } from '../components/Drawer'
import { api } from '../lib/api'
import { nowWithLocalOffset } from '../lib/time'
import { overloadColor, overloadPercent } from '../lib/muscleVolume'
import type { Muscle, MuscleWeeklyVolume } from '../lib/types'

/**
 * Exempt from the unified GroupedList pattern — its row needs the
 * weekly-overload progress bar, which is the whole point of the screen,
 * not an incidental extra. See docs/specs/0003-functional-requirements.md
 * "Muscles list". Still navigates to a separate Edit Muscle screen on
 * click, same as every other entity — only the list's own rendering is
 * bespoke. The archived-filter toggle lives in its own drawer, same as
 * the unified pattern's, per that doc's "List screens" exceptions.
 */
export function MusclesPage() {
  const navigate = useNavigate()
  const [volumes, setVolumes] = useState<MuscleWeeklyVolume[]>([])
  const [archived, setArchived] = useState<Muscle[]>([])
  const [showArchived, setShowArchived] = useState(false)
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')

  async function refresh() {
    setLoading(true)
    const [vols, archivedRows] = await Promise.all([
      api.get<MuscleWeeklyVolume[]>(`/muscles/weekly-volume?now=${encodeURIComponent(nowWithLocalOffset())}`),
      api.get<Muscle[]>('/muscles?archived=true'),
    ])
    setVolumes(vols)
    setArchived(archivedRows)
    setLoading(false)
  }

  useEffect(() => {
    refresh()
  }, [])

  async function handleRestore(id: string) {
    await api.post(`/muscles/${id}/restore`)
    await refresh()
  }

  if (loading) return <div className="page">Loading…</div>

  const filtered = query.trim()
    ? volumes.filter((v) => v.name.toLowerCase().includes(query.trim().toLowerCase()))
    : volumes

  return (
    <Drawer
      title="Muscles"
      actionButton={<button onClick={() => navigate('/muscles/new')}>+ Create new</button>}
      drawerContent={
        <div className="archived-section">
          <button onClick={() => setShowArchived((s) => !s)}>
            {showArchived ? 'Hide' : 'Show'} archived ({archived.length})
          </button>
          {showArchived && (
            <ul>
              {archived.map((m) => (
                <li key={m.id}>
                  <span className="inline-form">
                    {m.name}
                    <button onClick={() => handleRestore(m.id)}>Restore</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      }
    >
      {volumes.length > 0 && (
        <input
          type="text"
          className="picker-search"
          placeholder="Search…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}

      {volumes.length === 0 ? (
        <p>There's nothing here yet.</p>
      ) : filtered.length === 0 ? (
        <p>No matches.</p>
      ) : (
        <ul className="muscle-list">
          {filtered.map((v) => (
            <li key={v.muscle_id} className="muscle-card">
              <button className="muscle-card-button" onClick={() => navigate(`/muscles/${v.muscle_id}`)}>
                <div className="muscle-card-header">
                  <span>{v.name}</span>
                </div>
                <div className="volume-bar-track">
                  <div
                    className={`volume-bar-fill volume-${overloadColor(v.this_week, v.last_week)}`}
                    style={{ width: `${overloadPercent(v.this_week, v.last_week) * 100}%` }}
                  >
                    <span className="volume-label">
                      {v.this_week}/{v.last_week}
                    </span>
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <p>
        <button onClick={() => navigate('/')}>Back</button>
      </p>
    </Drawer>
  )
}

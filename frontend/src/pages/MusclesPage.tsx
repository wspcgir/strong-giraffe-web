import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { nowWithLocalOffset } from '../lib/time'
import { overloadColor, overloadPercent } from '../lib/muscleVolume'
import type { DeleteResult, Muscle, MuscleWeeklyVolume } from '../lib/types'

export function MusclesPage() {
  const [volumes, setVolumes] = useState<MuscleWeeklyVolume[]>([])
  const [archived, setArchived] = useState<Muscle[]>([])
  const [showArchived, setShowArchived] = useState(false)
  const [loading, setLoading] = useState(true)
  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')
  const [message, setMessage] = useState<string | null>(null)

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

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    if (!newName.trim()) return
    await api.post('/muscles', { name: newName.trim() })
    setNewName('')
    await refresh()
  }

  function startEdit(id: string, name: string) {
    setEditingId(id)
    setEditingName(name)
    setMessage(null)
  }

  async function saveEdit(id: string) {
    await api.patch(`/muscles/${id}`, { name: editingName.trim() })
    setEditingId(null)
    await refresh()
  }

  async function handleDelete(id: string) {
    const result = await api.delete<DeleteResult>(`/muscles/${id}`)
    if (result.status === 'confirm_required') {
      if (window.confirm(`${result.message}\n\nDelete anyway?`)) {
        await api.delete<DeleteResult>(`/muscles/${id}?confirm=true`)
        setMessage('Deleted.')
      } else {
        return
      }
    } else {
      setMessage(result.message)
    }
    await refresh()
  }

  async function handleRestore(id: string) {
    await api.post(`/muscles/${id}/restore`)
    await refresh()
  }

  if (loading) return <div className="page">Loading…</div>

  return (
    <div className="page">
      <h1>Muscles</h1>
      {message && <p className="notice">{message}</p>}
      <form onSubmit={handleCreate} className="inline-form">
        <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New muscle name" />
        <button type="submit">Add</button>
      </form>

      {volumes.length === 0 ? (
        <p>There's nothing here yet.</p>
      ) : (
        <ul className="muscle-list">
          {volumes.map((v) => (
            <li key={v.muscle_id} className="muscle-card">
              {editingId === v.muscle_id ? (
                <span className="inline-form">
                  <input value={editingName} onChange={(e) => setEditingName(e.target.value)} />
                  <button onClick={() => saveEdit(v.muscle_id)}>Save</button>
                  <button onClick={() => setEditingId(null)}>Cancel</button>
                </span>
              ) : (
                <>
                  <div className="muscle-card-header">
                    <span>{v.name}</span>
                    <span>
                      <button onClick={() => startEdit(v.muscle_id, v.name)}>Edit</button>
                      <button onClick={() => handleDelete(v.muscle_id)}>Delete</button>
                    </span>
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
                </>
              )}
            </li>
          ))}
        </ul>
      )}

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

      <p>
        <Link to="/">Back</Link>
      </p>
    </div>
  )
}

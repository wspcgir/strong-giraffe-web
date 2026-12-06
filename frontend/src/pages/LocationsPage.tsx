import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import type { DeleteResult, Location } from '../lib/types'

export function LocationsPage() {
  const [locations, setLocations] = useState<Location[]>([])
  const [loading, setLoading] = useState(true)
  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')
  const [message, setMessage] = useState<string | null>(null)

  async function refresh() {
    setLoading(true)
    const rows = await api.get<Location[]>('/locations')
    setLocations(rows)
    setLoading(false)
  }

  useEffect(() => {
    refresh()
  }, [])

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    if (!newName.trim()) return
    await api.post('/locations', { name: newName.trim() })
    setNewName('')
    await refresh()
  }

  function startEdit(loc: Location) {
    setEditingId(loc.id)
    setEditingName(loc.name)
    setMessage(null)
  }

  async function saveEdit(id: string) {
    await api.patch(`/locations/${id}`, { name: editingName.trim() })
    setEditingId(null)
    await refresh()
  }

  // Mirrors the backend's archive-or-confirm rule: a dependents-having
  // location archives immediately (no confirmation needed, reversible);
  // a clean one needs an explicit second call with ?confirm=true.
  async function handleDelete(id: string) {
    const result = await api.delete<DeleteResult>(`/locations/${id}`)
    if (result.status === 'confirm_required') {
      if (window.confirm(`${result.message}\n\nDelete anyway?`)) {
        await api.delete<DeleteResult>(`/locations/${id}?confirm=true`)
        setMessage('Deleted.')
      } else {
        return
      }
    } else {
      setMessage(result.message)
    }
    await refresh()
  }

  if (loading) return <div className="page">Loading…</div>

  return (
    <div className="page">
      <h1>Locations</h1>
      {message && <p className="notice">{message}</p>}
      <form onSubmit={handleCreate} className="inline-form">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New location name"
        />
        <button type="submit">Add</button>
      </form>
      {locations.length === 0 ? (
        <p>There's nothing here yet.</p>
      ) : (
        <ul>
          {locations.map((loc) => (
            <li key={loc.id}>
              {editingId === loc.id ? (
                <span className="inline-form">
                  <input value={editingName} onChange={(e) => setEditingName(e.target.value)} />
                  <button onClick={() => saveEdit(loc.id)}>Save</button>
                  <button onClick={() => setEditingId(null)}>Cancel</button>
                </span>
              ) : (
                <span className="inline-form">
                  {loc.name}
                  <button onClick={() => startEdit(loc)}>Edit</button>
                  <button onClick={() => handleDelete(loc.id)}>Delete</button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <Link to="/">Back</Link>
    </div>
  )
}

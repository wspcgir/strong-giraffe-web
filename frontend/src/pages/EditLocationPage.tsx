import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Drawer } from '../components/Drawer'
import { api } from '../lib/api'
import type { DeleteResult, Location } from '../lib/types'

export function EditLocationPage() {
  const { id: routeId } = useParams<{ id: string }>()
  const isNew = routeId === 'new'
  const navigate = useNavigate()

  const [loading, setLoading] = useState(!isNew)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (isNew || !routeId) return
    api.get<Location>(`/locations/${routeId}`).then((loc) => {
      setName(loc.name)
      setLoading(false)
    })
  }, [routeId, isNew])

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      if (isNew) {
        await api.post('/locations', { name: name.trim() })
      } else {
        await api.patch(`/locations/${routeId}`, { name: name.trim() })
      }
      navigate('/locations')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (isNew || !routeId) return
    const result = await api.delete<DeleteResult>(`/locations/${routeId}`)
    if (result.status === 'confirm_required') {
      if (!window.confirm(`${result.message}\n\nDelete anyway?`)) return
      await api.delete<DeleteResult>(`/locations/${routeId}?confirm=true`)
    }
    navigate('/locations')
  }

  if (loading) return <div className="page">Loading…</div>

  return (
    <Drawer
      title={isNew ? 'New Location' : 'Edit Location'}
      actionButton={
        <button form="edit-location-form" type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      }
      drawerContent={!isNew && <button onClick={handleDelete}>Delete</button>}
    >
      <form id="edit-location-form" onSubmit={handleSave}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </label>
      </form>
      <p>
        <button onClick={() => navigate('/locations')}>Back</button>
      </p>
    </Drawer>
  )
}

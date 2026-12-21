import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Drawer } from '../components/Drawer'
import { api } from '../lib/api'
import type { DeleteResult, Muscle } from '../lib/types'

export function EditMusclePage() {
  const { id: routeId } = useParams<{ id: string }>()
  const isNew = routeId === 'new'
  const navigate = useNavigate()

  const [loading, setLoading] = useState(!isNew)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (isNew || !routeId) return
    api.get<Muscle>(`/muscles/${routeId}`).then((m) => {
      setName(m.name)
      setLoading(false)
    })
  }, [routeId, isNew])

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      if (isNew) {
        await api.post('/muscles', { name: name.trim() })
      } else {
        await api.patch(`/muscles/${routeId}`, { name: name.trim() })
      }
      navigate('/muscles')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (isNew || !routeId) return
    const result = await api.delete<DeleteResult>(`/muscles/${routeId}`)
    if (result.status === 'confirm_required') {
      if (!window.confirm(`${result.message}\n\nDelete anyway?`)) return
      await api.delete<DeleteResult>(`/muscles/${routeId}?confirm=true`)
    }
    navigate('/muscles')
  }

  if (loading) return <div className="page">Loading…</div>

  return (
    <Drawer
      title={isNew ? 'New Muscle' : 'Edit Muscle'}
      actionButton={
        <button form="edit-muscle-form" type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      }
      drawerContent={!isNew && <button onClick={handleDelete}>Delete</button>}
    >
      <form id="edit-muscle-form" onSubmit={handleSave}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </label>
      </form>
      <p>
        <button onClick={() => navigate('/muscles')}>Back</button>
      </p>
    </Drawer>
  )
}

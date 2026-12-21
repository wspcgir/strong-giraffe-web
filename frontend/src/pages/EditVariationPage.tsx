import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Drawer } from '../components/Drawer'
import { SelectionPicker } from '../components/SelectionPicker'
import { api } from '../lib/api'
import type { DeleteResult, ExerciseVariation, Location } from '../lib/types'

/**
 * Standalone screen reached from a variation's pencil icon wherever
 * variations are selectable (Edit Set's Select Variation picker) — not
 * the inline variation editing on Edit Exercise's own page, which is a
 * different, already-correct pattern for that specific screen. The
 * native app had NO delete action here at all (empty drawer); this adds
 * one, following the same archive-or-confirm rule as everything else.
 * See docs/specs/0003-functional-requirements.md "Edit Variation".
 */
export function EditVariationPage() {
  const { id: routeId } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const isNew = routeId === 'new'
  const exerciseIdForNew = searchParams.get('exercise_id')
  const navigate = useNavigate()

  const [loading, setLoading] = useState(!isNew)
  const [view, setView] = useState<'form' | 'selectLocation'>('form')
  const [name, setName] = useState('New Variation')
  const [locationId, setLocationId] = useState<string | null>(null)
  const [locationName, setLocationName] = useState<string | null>(null)
  const [locations, setLocations] = useState<Location[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.get<Location[]>('/locations').then(setLocations)
  }, [])

  useEffect(() => {
    if (isNew || !routeId) return
    api.get<ExerciseVariation>(`/exercise_variations/${routeId}`).then((v) => {
      setName(v.name)
      setLocationId(v.location_id)
      setLocationName(v.location_name)
      setLoading(false)
    })
  }, [routeId, isNew])

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      if (isNew) {
        if (!exerciseIdForNew) return
        await api.post(`/exercises/${exerciseIdForNew}/variations`, { name: name.trim(), location_id: locationId })
      } else {
        await api.patch(`/exercise_variations/${routeId}`, { name: name.trim(), location_id: locationId })
      }
      navigate(-1)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (isNew || !routeId) return
    const result = await api.delete<DeleteResult>(`/exercise_variations/${routeId}`)
    if (result.status === 'confirm_required') {
      if (!window.confirm(`${result.message}\n\nDelete anyway?`)) return
      await api.delete<DeleteResult>(`/exercise_variations/${routeId}?confirm=true`)
    }
    navigate(-1)
  }

  if (loading) return <div className="page">Loading…</div>

  if (view === 'selectLocation') {
    return (
      <SelectionPicker
        title="Select Location"
        items={locations}
        displayName={(loc) => loc.name}
        onSelect={(loc) => {
          setLocationId(loc.id)
          setLocationName(loc.name)
          setView('form')
        }}
        onEdit={(loc) => navigate(`/locations/${loc.id}`)}
        onCreateNew={() => navigate('/locations/new')}
        onCancel={() => setView('form')}
        onClear={() => {
          setLocationId(null)
          setLocationName(null)
          setView('form')
        }}
      />
    )
  }

  return (
    <Drawer
      title={isNew ? 'New Variation' : 'Edit Variation'}
      actionButton={
        <button form="edit-variation-form" type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      }
      drawerContent={!isNew && <button onClick={handleDelete}>Delete</button>}
    >
      <form id="edit-variation-form" onSubmit={handleSave}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </label>
        <label>
          Location
          <button type="button" className="selection-field" onClick={() => setView('selectLocation')}>
            {locationName ?? 'No Location'}
          </button>
        </label>
      </form>
      <p>
        <button onClick={() => navigate(-1)}>Back</button>
      </p>
    </Drawer>
  )
}

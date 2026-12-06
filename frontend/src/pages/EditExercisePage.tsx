import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import type { DeleteResult, Exercise, ExerciseVariation, Location, Muscle } from '../lib/types'

interface VariationDraft {
  key: string
  /** null = not yet created — created on Save, same as the exercise itself. */
  id: string | null
  name: string
  location_id: string | null
}

/**
 * Handles both /exercises/new (a draft — nothing exists until Save) and
 * /exercises/:id (editing an existing one). Per the create-on-save
 * decision, the Variations section only appears once the exercise
 * itself has been saved at least once — a draft exercise has no id to
 * attach variations to. Per the explicit-save-everywhere decision, every
 * field on this page (the exercise's own name/muscle, and every
 * variation's name/location, including newly added ones) is staged
 * locally and committed together in one Save, not auto-saved per field.
 * See docs/specs/0003-functional-requirements.md ("Edit Exercise").
 */
export function EditExercisePage() {
  const { id: routeId } = useParams<{ id: string }>()
  const isNew = routeId === 'new'
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [muscles, setMuscles] = useState<Muscle[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [exerciseId, setExerciseId] = useState<string | null>(isNew ? null : routeId ?? null)
  const [name, setName] = useState('')
  const [muscleId, setMuscleId] = useState('')
  const [variations, setVariations] = useState<VariationDraft[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    async function load() {
      setLoading(true)
      const [mus, locs] = await Promise.all([api.get<Muscle[]>('/muscles'), api.get<Location[]>('/locations')])
      setMuscles(mus)
      setLocations(locs)

      if (!isNew && routeId) {
        const [ex, vars] = await Promise.all([
          api.get<Exercise>(`/exercises/${routeId}`),
          api.get<ExerciseVariation[]>(`/exercises/${routeId}/variations`),
        ])
        setName(ex.name)
        setMuscleId(ex.muscle_id)
        setVariations(vars.map((v) => ({ key: v.id, id: v.id, name: v.name, location_id: v.location_id })))
      } else {
        setMuscleId(mus[0]?.id ?? '')
      }
      setLoading(false)
    }
    load()
  }, [routeId, isNew])

  function addVariationDraft() {
    setVariations((vs) => [
      ...vs,
      { key: `draft-${Date.now()}-${Math.random()}`, id: null, name: 'New Variation', location_id: null },
    ])
  }

  function updateVariation(key: string, patch: Partial<VariationDraft>) {
    setVariations((vs) => vs.map((v) => (v.key === key ? { ...v, ...patch } : v)))
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      let currentId = exerciseId
      if (currentId === null) {
        const created = await api.post<Exercise>('/exercises', { name: name.trim(), muscle_id: muscleId })
        currentId = created.id
        setExerciseId(created.id)
      } else {
        await api.patch(`/exercises/${currentId}`, { name: name.trim(), muscle_id: muscleId })
      }

      for (const v of variations) {
        if (v.id === null) {
          await api.post(`/exercises/${currentId}/variations`, { name: v.name.trim(), location_id: v.location_id })
        } else {
          await api.patch(`/exercise_variations/${v.id}`, { name: v.name.trim(), location_id: v.location_id })
        }
      }

      if (isNew) {
        navigate(`/exercises/${currentId}`, { replace: true })
      } else {
        navigate('/exercises')
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!exerciseId) return
    const result = await api.delete<DeleteResult>(`/exercises/${exerciseId}`)
    if (result.status === 'confirm_required') {
      if (!window.confirm(`${result.message}\n\nDelete anyway?`)) return
      await api.delete<DeleteResult>(`/exercises/${exerciseId}?confirm=true`)
    }
    navigate('/exercises')
  }

  if (loading) return <div className="page">Loading…</div>
  if (muscles.length === 0) return <Navigate to="/" replace />

  return (
    <div className="page">
      <h1>{isNew ? 'New Exercise' : 'Edit Exercise'}</h1>
      <form onSubmit={handleSave}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </label>
        <label>
          Muscle
          <select value={muscleId} onChange={(e) => setMuscleId(e.target.value)}>
            {muscles.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>

        {!isNew && (
          <fieldset>
            <legend>Variations</legend>
            {variations.length === 0 && <p>No variations yet.</p>}
            {variations.map((v) => (
              <div key={v.key} className="inline-form variation-row">
                <input
                  value={v.name}
                  onChange={(e) => updateVariation(v.key, { name: e.target.value })}
                  placeholder="Variation name"
                />
                <select
                  value={v.location_id ?? ''}
                  onChange={(e) => updateVariation(v.key, { location_id: e.target.value || null })}
                >
                  <option value="">No location</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>
            ))}
            <button type="button" onClick={addVariationDraft}>
              + Add Variation
            </button>
          </fieldset>
        )}

        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </form>

      {!isNew && <button onClick={handleDelete}>Delete</button>}

      <p>
        <Link to="/exercises">Back</Link>
      </p>
    </div>
  )
}

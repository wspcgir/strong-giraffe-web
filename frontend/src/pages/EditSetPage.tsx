import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Drawer } from '../components/Drawer'
import { SelectionPicker } from '../components/SelectionPicker'
import { api } from '../lib/api'
import { seriesFromPreviousSets } from '../lib/barChart'
import { formatDateHeading, formatDateTime, groupSetsByDayThenExercise } from '../lib/grouping'
import { intensityColorClass, intensityLabel } from '../lib/intensity'
import { nowWithLocalOffset } from '../lib/time'
import type { DeleteResult, Exercise, ExerciseVariation, PlainSet, SetContent, SetSummary } from '../lib/types'

type View = 'form' | 'selectExercise' | 'selectVariation'

/**
 * Handles both /sets/new (create-on-save: nothing written until Save,
 * timestamp captured once at draft-open) and /sets/:id (existing,
 * ?locked=true for view-only). Select Exercise/Select Variation are
 * in-component view-mode switches, not route changes — picking one
 * can't lose the rest of the draft, same component/state the whole
 * time. See docs/specs/0003-functional-requirements.md "Edit Set".
 */
export function EditSetPage() {
  const { id: routeId } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const isNew = routeId === 'new'
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<View>('form')
  const [locked, setLocked] = useState(searchParams.get('locked') === 'true')

  const [exerciseId, setExerciseId] = useState('')
  const [exerciseName, setExerciseName] = useState('')
  const [variationId, setVariationId] = useState<string | null>(null)
  const [variationName, setVariationName] = useState<string | null>(null)
  const [reps, setReps] = useState(10)
  const [weight, setWeight] = useState(0)
  const [intensity, setIntensity] = useState(2)
  const [comment, setComment] = useState('')
  const [displayTime, setDisplayTime] = useState('')
  const timeRef = useRef('')

  const [exercises, setExercises] = useState<Exercise[]>([])
  const [variations, setVariations] = useState<ExerciseVariation[]>([])
  const [previousSets, setPreviousSets] = useState<SetSummary[]>([])
  const [byVolume, setByVolume] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.get<Exercise[]>('/exercises').then(setExercises)
  }, [])

  useEffect(() => {
    async function load() {
      setLoading(true)
      if (isNew) {
        timeRef.current = nowWithLocalOffset()
        setDisplayTime(timeRef.current)
        const latest = await api.get<PlainSet | null>('/workout_sets/latest')
        if (latest) {
          setExerciseId(latest.exercise_id)
          setVariationId(latest.variation_id)
          setReps(latest.reps)
          setWeight(latest.weight)
        } else {
          const all = await api.get<Exercise[]>('/exercises')
          if (all.length > 0) setExerciseId(all[0].id)
        }
        setIntensity(2)
        setComment('')
      } else if (routeId) {
        const set = await api.get<SetContent>(`/workout_sets/${routeId}`)
        setExerciseId(set.exercise_id)
        setExerciseName(set.exercise_name)
        setVariationId(set.variation_id)
        setVariationName(set.variation_name)
        setReps(set.reps)
        setWeight(set.weight)
        setIntensity(set.intensity)
        setComment(set.comment)
        timeRef.current = set.time
        setDisplayTime(set.time)
      }
      setLoading(false)
    }
    load()
  }, [routeId, isNew])

  useEffect(() => {
    const found = exercises.find((e) => e.id === exerciseId)
    if (found) setExerciseName(found.name)
  }, [exercises, exerciseId])

  useEffect(() => {
    if (!exerciseId) return
    api.get<ExerciseVariation[]>(`/exercises/${exerciseId}/variations`).then(setVariations)
  }, [exerciseId])

  useEffect(() => {
    if (!exerciseId || !timeRef.current) return
    const params = new URLSearchParams({ exercise_id: exerciseId, before: timeRef.current, limit: '100' })
    if (variationId) params.set('variation_id', variationId)
    api.get<SetSummary[]>(`/workout_sets?${params.toString()}`).then(setPreviousSets)
    // timeRef is a ref precisely so it doesn't retrigger this fetch —
    // it's fixed once at load, only exerciseId/variationId should refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exerciseId, variationId, loading])

  function selectExercise(ex: Exercise) {
    setExerciseId(ex.id)
    setExerciseName(ex.name)
    setVariationId(null)
    setVariationName(null)
    setView('form')
  }

  function selectVariation(v: ExerciseVariation) {
    setVariationId(v.id)
    setVariationName(v.location_name ? `${v.name} (${v.location_name})` : v.name)
    setView('form')
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      if (isNew) {
        await api.post('/workout_sets', {
          exercise_id: exerciseId,
          variation_id: variationId,
          reps,
          weight,
          time: timeRef.current,
          intensity,
          comment,
        })
      } else {
        await api.patch(`/workout_sets/${routeId}`, {
          exercise_id: exerciseId,
          variation_id: variationId,
          reps,
          weight,
          intensity,
          comment,
        })
      }
      navigate('/sets')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (isNew || !routeId) return
    const result = await api.delete<DeleteResult>(`/workout_sets/${routeId}`)
    if (result.status === 'confirm_required') {
      if (!window.confirm(`${result.message}\n\nDelete anyway?`)) return
      await api.delete<DeleteResult>(`/workout_sets/${routeId}?confirm=true`)
    }
    navigate('/sets')
  }

  // "saves your current in-progress edits first, then opens that older
  // set locked" — only meaningful for an existing set; a brand-new,
  // never-saved draft has nothing to save first.
  async function openPreviousSet(setId: string) {
    if (!isNew && routeId) {
      await api.patch(`/workout_sets/${routeId}`, {
        exercise_id: exerciseId,
        variation_id: variationId,
        reps,
        weight,
        intensity,
        comment,
      })
    }
    navigate(`/sets/${setId}?locked=true`)
  }

  const series = useMemo(() => seriesFromPreviousSets(previousSets, byVolume), [previousSets, byVolume])
  const maxHeight = Math.max(1, ...series.map((s) => s.height))
  const dayGroups = useMemo(() => groupSetsByDayThenExercise(previousSets), [previousSets])

  if (loading) return <div className="page">Loading…</div>

  if (view === 'selectExercise') {
    return (
      <SelectionPicker
        title="Select Exercise"
        items={exercises}
        displayName={(ex) => ex.name}
        onSelect={selectExercise}
        onEdit={(ex) => navigate(`/exercises/${ex.id}`)}
        onCreateNew={() => navigate('/exercises/new')}
        onCancel={() => setView('form')}
      />
    )
  }

  if (view === 'selectVariation') {
    return (
      <SelectionPicker
        title="Select Variation"
        items={variations}
        displayName={(v) => (v.location_name ? `${v.name} (${v.location_name})` : v.name)}
        onSelect={selectVariation}
        onEdit={(v) => navigate(`/exercise_variations/${v.id}`)}
        onCreateNew={() => navigate(`/exercise_variations/new?exercise_id=${exerciseId}`)}
        onCancel={() => setView('form')}
      />
    )
  }

  return (
    <Drawer
      title={locked ? 'View Set' : 'Edit Set'}
      actionButton={
        <button form="edit-set-form" type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      }
      drawerContent={
        <>
          <label>
            <input type="checkbox" checked={locked} onChange={(e) => setLocked(e.target.checked)} /> Locked
          </label>
          {!isNew && <button onClick={handleDelete}>Delete</button>}
        </>
      }
    >
      <p>{displayTime && formatDateTime(displayTime)}</p>

      <form id="edit-set-form" onSubmit={handleSave}>
        <label>
          Exercise
          <button
            type="button"
            className="selection-field"
            disabled={locked}
            onClick={() => setView('selectExercise')}
          >
            {exerciseName || 'Select…'}
          </button>
        </label>
        <label>
          Variation
          <button
            type="button"
            className="selection-field"
            disabled={locked}
            onClick={() => setView('selectVariation')}
          >
            {variationName ?? 'N/A'}
          </button>
        </label>
        <label>
          Reps
          <input
            type="number"
            value={reps}
            disabled={locked}
            onChange={(e) => setReps(Number(e.target.value))}
          />
        </label>
        <label>
          Weight
          <input
            type="number"
            step="0.5"
            value={weight}
            disabled={locked}
            onChange={(e) => setWeight(Number(e.target.value))}
          />
        </label>
        <label>
          Intensity: {intensityLabel(intensity)}
          <input
            type="range"
            min={0}
            max={4}
            step={1}
            value={intensity}
            disabled={locked}
            onChange={(e) => setIntensity(Number(e.target.value))}
          />
        </label>
        <label>
          Comment
          <textarea value={comment} disabled={locked} onChange={(e) => setComment(e.target.value)} />
        </label>
      </form>

      <section className="lookback-panel">
        <h2>Previous Sets</h2>
        <label>
          <input type="checkbox" checked={byVolume} onChange={(e) => setByVolume(e.target.checked)} /> By volume
        </label>

        {series.length > 0 && (
          <div className="bar-chart">
            {series.map((bar, i) => (
              <div key={i} className="bar-chart-col" title={bar.label}>
                <div
                  className={`bar-chart-bar ${bar.colorClass}`}
                  style={{ height: `${(bar.height / maxHeight) * 100}%` }}
                />
              </div>
            ))}
          </div>
        )}

        {dayGroups.map((day) => (
          <div key={day.dateKey} className="day-card">
            <h3>{formatDateHeading(day.date)}</h3>
            {day.groups.map((group) => (
              <div key={group[0].id} className="pill-row">
                {group.map((s) => (
                  <button
                    key={s.id}
                    className={`pill ${intensityColorClass(s.intensity)}`}
                    onClick={() => openPreviousSet(s.id)}
                  >
                    {s.reps} | {s.weight}
                  </button>
                ))}
              </div>
            ))}
          </div>
        ))}
      </section>

      <p>
        <button className="link-button" onClick={() => navigate('/sets')}>
          Back
        </button>
      </p>
    </Drawer>
  )
}

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Drawer } from '../components/Drawer'
import { SelectionPicker } from '../components/SelectionPicker'
import { api } from '../lib/api'
import { DEFAULT_MAX_BARS, seriesFromPreviousSets } from '../lib/barChart'
import { formatDateHeading, formatDateTime, groupSetsByDayThenExercise } from '../lib/grouping'
import { intensityColorClass, intensityLabel } from '../lib/intensity'
import { nowWithLocalOffset } from '../lib/time'
import type { DeleteResult, Exercise, ExerciseVariation, PlainSet, SetContent, SetSummary, UserSettings } from '../lib/types'

type View = 'form' | 'selectExercise' | 'selectVariation'

// Target column width (bar + gap) used to size the previous-sets chart
// to its container — see the `chartBarCapacity` effect below.
const CHART_COL_PX = 12
const CHART_YAXIS_RESERVED_PX = 28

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
  const [reps, setReps] = useState<number | ''>(10)
  const [weight, setWeight] = useState<number | ''>(0)
  const [intensity, setIntensity] = useState(2)
  const [comment, setComment] = useState('')
  const [displayTime, setDisplayTime] = useState('')
  const timeRef = useRef('')

  const [exercises, setExercises] = useState<Exercise[]>([])
  const [variations, setVariations] = useState<ExerciseVariation[]>([])
  const [settings, setSettings] = useState<UserSettings | null>(null)
  const [previousSets, setPreviousSets] = useState<SetSummary[]>([])
  const [byVolume, setByVolume] = useState(false)
  const [saving, setSaving] = useState(false)
  const chartContainerRef = useRef<HTMLDivElement>(null)
  const [chartBarCapacity, setChartBarCapacity] = useState(DEFAULT_MAX_BARS)

  useEffect(() => {
    api.get<Exercise[]>('/exercises').then(setExercises)
    api.get<UserSettings>('/settings').then(setSettings)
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
    // Only a new set's variation choices are narrowed by the default
    // location — an existing set keeps its full variation list so its
    // already-chosen variation (possibly from a different location)
    // still resolves to a name.
    const locationId = isNew && settings?.use_default_location ? settings.default_location_id : null
    const query = locationId ? `?location_id=${locationId}` : ''
    api.get<ExerciseVariation[]>(`/exercises/${exerciseId}/variations${query}`).then(setVariations)
  }, [exerciseId, isNew, settings])

  useEffect(() => {
    if (!variationId) return
    const found = variations.find((v) => v.id === variationId)
    if (found) setVariationName(found.location_name ? `${found.name} (${found.location_name})` : found.name)
  }, [variations, variationId])

  useEffect(() => {
    if (!exerciseId || !timeRef.current) return
    const params = new URLSearchParams({ exercise_id: exerciseId, before: timeRef.current, limit: '100' })
    if (variationId) params.set('variation_id', variationId)
    api.get<SetSummary[]>(`/workout_sets?${params.toString()}`).then(setPreviousSets)
    // timeRef is a ref precisely so it doesn't retrigger this fetch —
    // it's fixed once at load, only exerciseId/variationId should refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exerciseId, variationId, loading])

  useEffect(() => {
    const el = chartContainerRef.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => {
      const available = entry.contentRect.width - CHART_YAXIS_RESERVED_PX
      setChartBarCapacity(Math.max(6, Math.floor(available / CHART_COL_PX)))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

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
          reps: reps === '' ? 0 : reps,
          weight: weight === '' ? 0 : weight,
          time: timeRef.current,
          intensity,
          comment,
        })
      } else {
        await api.patch(`/workout_sets/${routeId}`, {
          exercise_id: exerciseId,
          variation_id: variationId,
          reps: reps === '' ? 0 : reps,
          weight: weight === '' ? 0 : weight,
          intensity,
          comment,
        })
      }
      navigate('/')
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
    navigate('/')
  }

  // "saves your current in-progress edits first, then opens that older
  // set locked" — only meaningful for an existing set; a brand-new,
  // never-saved draft has nothing to save first.
  async function openPreviousSet(setId: string) {
    if (!isNew && routeId) {
      await api.patch(`/workout_sets/${routeId}`, {
        exercise_id: exerciseId,
        variation_id: variationId,
        reps: reps === '' ? 0 : reps,
        weight: weight === '' ? 0 : weight,
        intensity,
        comment,
      })
    }
    navigate(`/sets/${setId}?locked=true`)
  }

  const series = useMemo(
    () => seriesFromPreviousSets(previousSets, byVolume, chartBarCapacity),
    [previousSets, byVolume, chartBarCapacity],
  )
  const maxHeight = Math.max(1, ...series.map((s) => s.height))
  const xLabels = useMemo(
    () => series.map((bar, i) => (i > 0 && series[i - 1].label === bar.label ? '' : bar.label)),
    [series],
  )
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
        onClear={() => {
          setVariationId(null)
          setVariationName(null)
          setView('form')
        }}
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
          <label className="checkbox-label">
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
            onChange={(e) => setReps(e.target.value === '' ? '' : Number(e.target.value))}
          />
        </label>
        <label>
          Weight
          <input
            type="number"
            step="0.5"
            value={weight}
            disabled={locked}
            onChange={(e) => setWeight(e.target.value === '' ? '' : Number(e.target.value))}
          />
        </label>
        <label>
          Intensity: {intensityLabel(intensity)}
          <input
            type="range"
            className={`intensity-slider ${intensityColorClass(intensity)}`}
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
        <label className="checkbox-label">
          <input type="checkbox" checked={byVolume} onChange={(e) => setByVolume(e.target.checked)} /> By volume
        </label>

        <div className="bar-chart-container" ref={chartContainerRef}>
          {series.length > 0 && (
            <div className="bar-chart-wrapper">
              <div className="bar-chart-yaxis">
                <span>{Math.round(maxHeight)}</span>
                <span>{Math.round(maxHeight / 2)}</span>
                <span>0</span>
              </div>
              <div className="bar-chart">
                {series.map((bar, i) => (
                  <div key={i} className="bar-chart-col" title={`${bar.label}: ${bar.height}`}>
                    <div className="bar-chart-track">
                      <div
                        className={`bar-chart-bar ${bar.colorClass}`}
                        style={{ height: `${(bar.height / maxHeight) * 100}%` }}
                      />
                    </div>
                    <span className="bar-chart-date">{xLabels[i]}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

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
        <button onClick={() => navigate('/')}>Back</button>
      </p>
    </Drawer>
  )
}

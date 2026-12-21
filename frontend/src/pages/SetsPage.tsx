import { Fragment, useEffect, useRef, useState, type TouchEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { api, ApiError } from '../lib/api'
import { Drawer } from '../components/Drawer'
import { MuscleWeekSummary } from '../components/MuscleWeekSummary'
import { SelectionPicker } from '../components/SelectionPicker'
import { TrainingCalendar } from '../components/TrainingCalendar'
import { downloadFile } from '../lib/download'
import { formatDateHeading, groupSetsByDayThenExercise, muscleBreakdownForDay } from '../lib/grouping'
import { intensityColorClass } from '../lib/intensity'
import { localTimestampForFilename, nowWithLocalOffset } from '../lib/time'
import type { Backup, Exercise, Location, Muscle, MuscleWeeklyVolume, SetSummary, UserSettings } from '../lib/types'

const SWIPE_THRESHOLD_PX = 50

/**
 * Home merged into Sets — this is now the top-level landing page (route
 * "/"). Locations/Muscles/Exercises navigation, the signed-in email,
 * and Backup/Restore/Export CSV all moved into the drawer (see
 * docs/specs/0003-functional-requirements.md "Home" and "Sets list" —
 * a web-only deviation from the ported native-app screen split).
 * Exempt from the unified GroupedList pattern — a day-grouped history
 * view, not a flat list of named entities.
 */
export function SetsPage() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const [sets, setSets] = useState<SetSummary[]>([])
  const [muscles, setMuscles] = useState<Muscle[]>([])
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [muscleVolumes, setMuscleVolumes] = useState<MuscleWeeklyVolume[]>([])
  const [settings, setSettings] = useState<UserSettings | null>(null)
  const [view, setView] = useState<'main' | 'selectDefaultLocation'>('main')
  const [tab, setTab] = useState<'history' | 'overview'>('history')
  const [openVariations, setOpenVariations] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState<{ text: string; isError: boolean } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const swipeStartX = useRef<number | null>(null)

  useEffect(() => {
    Promise.all([
      api.get<SetSummary[]>('/workout_sets'),
      api.get<Muscle[]>('/muscles'),
      api.get<Exercise[]>('/exercises'),
      api.get<Location[]>('/locations'),
      api.get<UserSettings>('/settings'),
      api.get<MuscleWeeklyVolume[]>(`/muscles/weekly-volume?now=${encodeURIComponent(nowWithLocalOffset())}`),
    ]).then(([s, mus, ex, locs, settingsRes, vols]) => {
      setSets(s)
      setMuscles(mus)
      setExercises(ex)
      setLocations(locs)
      setSettings(settingsRes)
      setMuscleVolumes(vols)
      setLoading(false)
    })
  }, [])

  async function updateSettings(next: { default_location_id: string | null; use_default_location: boolean }) {
    setSettings(await api.patch<UserSettings>('/settings', next))
  }

  function handleSelectDefaultLocation(location: Location) {
    updateSettings({ default_location_id: location.id, use_default_location: settings?.use_default_location ?? false })
    setView('main')
  }

  function handleClearDefaultLocation() {
    updateSettings({ default_location_id: null, use_default_location: false })
    setView('main')
  }

  function handleUseDefaultLocationToggle(checked: boolean) {
    if (!settings?.default_location_id) return
    updateSettings({ default_location_id: settings.default_location_id, use_default_location: checked })
  }

  async function handleBackup() {
    try {
      const backup = await api.get<Backup>('/backup')
      downloadFile(`strong-giraffe-backup-${localTimestampForFilename()}.json`, JSON.stringify(backup), 'application/json')
      setStatus({ text: 'Backup created!', isError: false })
    } catch (e) {
      setStatus({ text: `Error creating backup: ${e instanceof ApiError ? e.message : String(e)}`, isError: true })
    }
  }

  async function handleRestoreFile(file: File) {
    let parsed: Backup
    try {
      parsed = JSON.parse(await file.text())
    } catch (e) {
      setStatus({ text: `Backup was malformed: ${e instanceof Error ? e.message : String(e)}`, isError: true })
      return
    }
    try {
      await api.post('/backup', parsed)
      setStatus({ text: 'Restore complete!', isError: false })
    } catch (e) {
      setStatus({ text: `Error restoring backup: ${e instanceof ApiError ? e.message : String(e)}`, isError: true })
    }
  }

  async function handleExportCSV() {
    try {
      const csv = await api.getText('/export/csv')
      // Confusingly also named with the "-backup-" prefix, not "-export-"
      // — native naming quirk, not a requirement to replicate, but kept
      // as-is per docs/specs/0003-functional-requirements.md "Home".
      downloadFile(`strong-giraffe-backup-${localTimestampForFilename()}.csv`, csv, 'text/csv')
      setStatus({ text: 'Export created!', isError: false })
    } catch (e) {
      setStatus({ text: `Error creating export: ${e instanceof ApiError ? e.message : String(e)}`, isError: true })
    }
  }

  if (loading) return <div className="page">Loading…</div>

  const canShowExercises = muscles.length > 0
  const canShowSetsContent = canShowExercises && exercises.length > 0
  const days = groupSetsByDayThenExercise(sets)
  const exerciseMuscleId = new Map(exercises.map((e) => [e.id, e.muscle_id]))
  const muscleNames = new Map(muscles.map((m) => [m.id, m.name]))

  function toggleVariation(key: string) {
    setOpenVariations((open) => {
      const next = new Set(open)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function onPagerTouchStart(e: TouchEvent) {
    swipeStartX.current = e.touches[0].clientX
  }

  function onPagerTouchEnd(e: TouchEvent) {
    if (swipeStartX.current === null) return
    const deltaX = e.changedTouches[0].clientX - swipeStartX.current
    swipeStartX.current = null
    if (deltaX > SWIPE_THRESHOLD_PX) setTab('history')
    else if (deltaX < -SWIPE_THRESHOLD_PX) setTab('overview')
  }

  if (view === 'selectDefaultLocation') {
    return (
      <SelectionPicker
        title="Select Default Location"
        items={locations}
        displayName={(loc) => loc.name}
        onSelect={handleSelectDefaultLocation}
        onEdit={(loc) => navigate(`/locations/${loc.id}`)}
        onCreateNew={() => navigate('/locations/new')}
        onCancel={() => setView('main')}
        onClear={handleClearDefaultLocation}
      />
    )
  }

  return (
    <Drawer
      title="Strong Giraffe"
      actionButton={canShowSetsContent && <button onClick={() => navigate('/sets/new')}>+ New Set</button>}
      bottomBarCenter={
        canShowSetsContent && (
          <div className="pager-dots">
            <button
              className={`pager-dot${tab === 'history' ? ' pager-dot-filled' : ''}`}
              onClick={() => setTab('history')}
              aria-label="History"
            />
            <button
              className={`pager-dot${tab === 'overview' ? ' pager-dot-filled' : ''}`}
              onClick={() => setTab('overview')}
              aria-label="Overview"
            />
          </div>
        )
      }
      drawerContent={
        <>
          <p>Signed in as {user?.email}</p>
          <button onClick={() => logout()}>Log out</button>
          <button onClick={handleBackup}>Backup</button>
          <button onClick={() => fileInputRef.current?.click()}>Restore</button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) handleRestoreFile(file)
            }}
          />
          <button onClick={handleExportCSV}>Export CSV</button>
          <nav className="home-nav">
            <Link to="/locations">Locations</Link>
            <Link to="/muscles">Muscles</Link>
            {canShowExercises && <Link to="/exercises">Exercises</Link>}
          </nav>
          <div className="default-location-section">
            <label>
              Default Location
              <button type="button" className="selection-field" onClick={() => setView('selectDefaultLocation')}>
                {settings?.default_location_name ?? 'Select…'}
              </button>
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={settings?.use_default_location ?? false}
                disabled={!settings?.default_location_id}
                onChange={(e) => handleUseDefaultLocationToggle(e.target.checked)}
              />
              Filter new sets by default location
            </label>
          </div>
        </>
      }
    >
      {status && <p className={status.isError ? 'error' : 'notice'}>{status.text}</p>}

      {!canShowExercises ? (
        <p>Create a Muscle to get started.</p>
      ) : !canShowSetsContent ? (
        <p>Create an Exercise to start logging sets.</p>
      ) : (
        <div className="sets-pager" onTouchStart={onPagerTouchStart} onTouchEnd={onPagerTouchEnd}>
          <div className={`sets-pager-page sets-pager-history${tab === 'history' ? ' sets-pager-active' : ''}`}>
            {days.length === 0 ? (
              <p>There's nothing here yet.</p>
            ) : (
              days.map((day) => {
                const daySets = day.groups.flat()
                const breakdown = muscleBreakdownForDay(daySets, exerciseMuscleId, muscleNames)
                return (
                  <div key={day.dateKey} className="day-card">
                    <h2>{formatDateHeading(day.date)}</h2>
                    <div className="day-card-body">
                      <div className="day-card-exercises">
                        {day.groups.map((group) => {
                          const first = group[0]
                          const groupKey = `${day.dateKey}:${first.exercise_id}:${first.variation_id ?? ''}`
                          const isOpen = openVariations.has(groupKey)
                          return (
                            <div key={groupKey} className="exercise-group">
                              <button
                                className="exercise-name-toggle"
                                onClick={() => first.variation_name && toggleVariation(groupKey)}
                              >
                                {first.exercise_name}
                                {first.variation_name && (
                                  <span className="chevron">{isOpen ? '▲' : '▼'}</span>
                                )}
                              </button>
                              {isOpen && first.variation_name && (
                                <p className="variation-name">{first.variation_name}</p>
                              )}
                              <div className="pill-row">
                                {group.map((s) => (
                                  <button
                                    key={s.id}
                                    className={`pill ${intensityColorClass(s.intensity)}`}
                                    onClick={() => navigate(`/sets/${s.id}`)}
                                  >
                                    {s.reps} | {s.weight}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                      {breakdown.length > 0 && (
                        <div className="muscle-breakdown">
                          {breakdown.map((m) => (
                            <Fragment key={m.muscleId}>
                              <span className={`muscle-breakdown-name${m.hasRed ? ' text-red' : ''}`}>
                                {m.muscleName}:
                              </span>
                              <span className="muscle-breakdown-value">
                                <span className={m.color === 'grey' ? undefined : `text-${m.color}`}>
                                  {m.total}
                                </span>
                                {m.parts.length > 1 && (
                                  <>
                                    {' ('}
                                    {m.parts.map((p, i) => (
                                      <span key={p.color}>
                                        {i > 0 && ','}
                                        <span className={`text-${p.color}`}>{p.count}</span>
                                      </span>
                                    ))}
                                    )
                                  </>
                                )}
                              </span>
                            </Fragment>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
          <div className={`sets-pager-page sets-pager-overview${tab === 'overview' ? ' sets-pager-active' : ''}`}>
            <TrainingCalendar sets={sets} />
            <MuscleWeekSummary volumes={muscleVolumes} />
          </div>
        </div>
      )}
    </Drawer>
  )
}

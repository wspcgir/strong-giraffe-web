import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { Drawer } from '../components/Drawer'
import { api, ApiError } from '../lib/api'
import { downloadFile } from '../lib/download'
import { localTimestampForFilename } from '../lib/time'
import type { Backup, Exercise, Muscle } from '../lib/types'

/**
 * Exercises/Sets links are hidden entirely when their prerequisites
 * don't exist — not shown-then-blocked with an in-page message. See
 * "Required prerequisites" in docs/specs/0003-functional-requirements.md;
 * that in-page-message pattern was the native app's behavior and was
 * explicitly rejected in favor of this one.
 */
export function HomePage() {
  const { user, logout } = useAuth()
  const [muscleCount, setMuscleCount] = useState<number | null>(null)
  const [exerciseCount, setExerciseCount] = useState<number | null>(null)
  const [status, setStatus] = useState<{ text: string; isError: boolean } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    Promise.all([api.get<Muscle[]>('/muscles'), api.get<Exercise[]>('/exercises')]).then(([mus, ex]) => {
      setMuscleCount(mus.length)
      setExerciseCount(ex.length)
    })
  }, [])

  const canShowExercises = (muscleCount ?? 0) > 0
  const canShowSets = canShowExercises && (exerciseCount ?? 0) > 0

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

  return (
    <Drawer
      title="Strong Giraffe"
      drawerContent={
        <>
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
        </>
      }
    >
      <p>Signed in as {user?.email}</p>
      {status && <p className={status.isError ? 'error' : 'notice'}>{status.text}</p>}
      <nav className="home-nav">
        <Link to="/locations">Locations</Link>
        <Link to="/muscles">Muscles</Link>
        {canShowExercises && <Link to="/exercises">Exercises</Link>}
        {canShowSets && <Link to="/sets">Sets</Link>}
      </nav>
      <button onClick={() => logout()}>Log out</button>
    </Drawer>
  )
}

export interface User {
  id: string
  email: string
  is_admin: boolean
}

export interface Location {
  id: string
  name: string
  archived_at: string | null
}

/** GET/PATCH /settings response shape — see docs/specs/0003-functional-requirements.md "Sets list". */
export interface UserSettings {
  default_location_id: string | null
  default_location_name: string | null
  use_default_location: boolean
}

export interface Muscle {
  id: string
  name: string
  archived_at: string | null
}

export interface MuscleWeeklyVolume {
  muscle_id: string
  name: string
  this_week: number
  last_week: number
}

export interface Exercise {
  id: string
  muscle_id: string
  name: string
  archived_at: string | null
}

export interface ExerciseVariation {
  id: string
  name: string
  location_id: string | null
  location_name: string | null
  archived_at: string | null
}

/**
 * GET/POST /backup shape — see docs/specs/0001-domain-model.md "Backup /
 * restore". Matches the native app's actual kotlinx.serialization output
 * exactly (ids and Reps/Weight/Comment wrapped as `{ value }`, field
 * names following the native property names, `time` as epoch seconds),
 * not a cleaner shape of this API's own invention — that's what makes a
 * real export out of the native Android app importable here. The
 * frontend only ever passes this through opaquely (download a blob,
 * upload a parsed blob) and never reads into it, but the shape is kept
 * accurate here rather than left stale.
 */
interface IdVal {
  value: string
}

export interface Backup {
  locations: { id: IdVal; name: string }[]
  muscles: { id: IdVal; name: string }[]
  exercises: { id: IdVal; name: string; muscle: IdVal }[]
  variations: { id: IdVal; name: string; exercise: IdVal; location: IdVal | null }[]
  sets: {
    id: IdVal
    exercise: IdVal
    location: IdVal | null
    equipment: IdVal | null
    variation: IdVal | null
    reps: { value: number }
    weight: { value: number }
    time: number
    intensity: number
    comment: { value: string }
  }[]
}

export interface DeleteResult {
  status: 'archived' | 'confirm_required' | 'deleted'
  message: string
}

/** List/lookback shape — no comment, see docs/specs/0001-domain-model.md. */
export interface SetSummary {
  id: string
  exercise_id: string
  exercise_name: string
  variation_id: string | null
  variation_name: string | null
  reps: number
  weight: number
  time: string
  intensity: number
}

/** Single-set detail shape — adds comment. */
export interface SetContent extends SetSummary {
  comment: string
}

/** GET /workout_sets/latest response shape (plain, not joined). */
export interface PlainSet {
  id: string
  exercise_id: string
  variation_id: string | null
  reps: number
  weight: number
  time: string
  intensity: number
  comment: string
}

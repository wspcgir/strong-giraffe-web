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

/** GET/POST /backup shape — see docs/specs/0001-domain-model.md "Backup / restore". */
export interface Backup {
  locations: { id: string; name: string }[]
  muscles: { id: string; name: string }[]
  exercises: { id: string; name: string; muscle_id: string }[]
  variations: { id: string; name: string; exercise_id: string; location_id: string | null }[]
  sets: {
    id: string
    exercise_id: string
    variation_id: string | null
    reps: number
    weight: number
    time: string
    intensity: number
    comment: string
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

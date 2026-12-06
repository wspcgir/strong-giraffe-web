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

export interface DeleteResult {
  status: 'archived' | 'confirm_required' | 'deleted'
  message: string
}

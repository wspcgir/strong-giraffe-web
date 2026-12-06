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

export interface DeleteResult {
  status: 'archived' | 'confirm_required' | 'deleted'
  message: string
}

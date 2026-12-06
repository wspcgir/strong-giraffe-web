import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

export function HomePage() {
  const { user, logout } = useAuth()

  return (
    <div className="page">
      <h1>Strong Giraffe</h1>
      <p>Signed in as {user?.email}</p>
      <nav className="home-nav">
        <Link to="/locations">Locations</Link>
        <Link to="/muscles">Muscles</Link>
        <Link to="/exercises">Exercises</Link>
        <Link to="/sets">Sets</Link>
      </nav>
      <button onClick={() => logout()}>Log out</button>
    </div>
  )
}

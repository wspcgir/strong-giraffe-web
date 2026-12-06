import { Link } from 'react-router-dom'

/**
 * Placeholder for screens not built yet (Muscles, Exercises, Sets) — see
 * docs/tasks/ for what's next. Exists so Home's nav links go somewhere
 * coherent rather than 404ing while those screens are still being built.
 */
export function ComingSoonPage({ title }: { title: string }) {
  return (
    <div className="page">
      <h1>{title}</h1>
      <p>Not built yet.</p>
      <Link to="/">Back</Link>
    </div>
  )
}

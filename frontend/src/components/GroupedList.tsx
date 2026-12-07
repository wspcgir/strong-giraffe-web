import { Link } from 'react-router-dom'
import { alphabeticGroups } from '../lib/alphabeticGroups'

/**
 * The unified standalone-list pattern — Locations, Exercises (Muscles
 * and Sets are exempt, see docs/specs/0003-functional-requirements.md
 * "List screens"). Alphabetic-grouped rows; since there's no parent flow
 * to hand a selection back to, Select and Edit collapse into one action
 * (tap the row, go to its edit screen) — unlike SelectionPicker, which
 * keeps them distinct for picker contexts.
 */
interface GroupedListProps<T extends { id: string }> {
  title: string
  items: T[]
  displayName: (item: T) => string
  onOpen: (item: T) => void
  onCreateNew: () => void
  archived?: {
    items: T[]
    showing: boolean
    onToggle: () => void
    onRestore: (item: T) => void
  }
}

export function GroupedList<T extends { id: string }>({
  title,
  items,
  displayName,
  onOpen,
  onCreateNew,
  archived,
}: GroupedListProps<T>) {
  const groups = alphabeticGroups(items, displayName)

  return (
    <div className="page">
      <h1>{title}</h1>
      <button onClick={onCreateNew}>+ Create new</button>
      {items.length === 0 ? (
        <p>There's nothing here yet.</p>
      ) : (
        groups.map(([letter, groupItems]) => (
          <div key={letter} className="group-section">
            <h2 className="group-letter">{letter}</h2>
            <ul>
              {groupItems.map((item) => (
                <li key={item.id}>
                  <button className="list-row-button" onClick={() => onOpen(item)}>
                    {displayName(item)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}

      {archived && (
        <div className="archived-section">
          <button onClick={archived.onToggle}>
            {archived.showing ? 'Hide' : 'Show'} archived ({archived.items.length})
          </button>
          {archived.showing && (
            <ul>
              {archived.items.map((item) => (
                <li key={item.id} className="inline-form">
                  {displayName(item)}
                  <button onClick={() => archived.onRestore(item)}>Restore</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <p>
        <Link to="/">Back</Link>
      </p>
    </div>
  )
}

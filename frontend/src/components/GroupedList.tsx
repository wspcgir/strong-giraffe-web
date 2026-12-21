import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { alphabeticGroups } from '../lib/alphabeticGroups'
import { Drawer } from './Drawer'

/**
 * The unified standalone-list pattern — Locations, Exercises (Muscles
 * and Sets are exempt, see docs/specs/0003-functional-requirements.md
 * "List screens"). Alphabetic-grouped rows; since there's no parent flow
 * to hand a selection back to, Select and Edit collapse into one action
 * (tap the row, go to its edit screen) — unlike SelectionPicker, which
 * keeps them distinct for picker contexts. The archived-filter toggle
 * lives in the drawer (a new web-port decision — neither native list
 * this maps to, `EditPageList`, has a drawer at all; see
 * docs/tasks/0020-drawer-pattern-and-backup-restore.md), "+ Create new"
 * is the bottom bar's action button.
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
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const filtered = query.trim()
    ? items.filter((item) => displayName(item).toLowerCase().includes(query.trim().toLowerCase()))
    : items
  const groups = alphabeticGroups(filtered, displayName)

  return (
    <Drawer
      title={title}
      actionButton={<button onClick={onCreateNew}>+ Create new</button>}
      drawerContent={
        archived && (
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
        )
      }
    >
      {items.length > 0 && (
        <input
          type="text"
          className="picker-search"
          placeholder="Search…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}

      {items.length === 0 ? (
        <p>There's nothing here yet.</p>
      ) : filtered.length === 0 ? (
        <p>No matches.</p>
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

      <p>
        <button onClick={() => navigate('/')}>Back</button>
      </p>
    </Drawer>
  )
}

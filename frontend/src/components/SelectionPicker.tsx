import { useState } from 'react'
import { alphabeticGroups } from '../lib/alphabeticGroups'
import { Drawer } from './Drawer'

/**
 * The unified picker-mode pattern — Select Exercise, Select Variation
 * (inside Edit Set), Select Location (inside Edit Variation/Edit
 * Exercise). Checkmark = "use this one for the thing I'm editing";
 * pencil = "go edit this record's own page, leaving what I was editing
 * on the back stack" — these stay distinct here, unlike GroupedList's
 * standalone screens where they collapse into one action. See
 * docs/specs/0003-functional-requirements.md "List screens".
 *
 * No drawer content: the native `SelectionPage`'s drawer only ever held
 * a sort-order picker, and that turned out to be dead code in every real
 * call site (always falls back to alphabetic) — see
 * docs/tasks/0020-drawer-pattern-and-backup-restore.md. "+ Create new"
 * is the bottom bar's action button, same slot as `GroupedList`.
 */
interface SelectionPickerProps<T extends { id: string }> {
  title: string
  items: T[]
  displayName: (item: T) => string
  onSelect: (item: T) => void
  onEdit: (item: T) => void
  onCreateNew: () => void
  onCancel?: () => void
  /** Only for fields where no selection is valid (e.g. a Variation's optional Location) — resets the field to unset. */
  onClear?: () => void
}

export function SelectionPicker<T extends { id: string }>({
  title,
  items,
  displayName,
  onSelect,
  onEdit,
  onCreateNew,
  onCancel,
  onClear,
}: SelectionPickerProps<T>) {
  const [query, setQuery] = useState('')
  const filtered = query.trim()
    ? items.filter((item) => displayName(item).toLowerCase().includes(query.trim().toLowerCase()))
    : items
  const groups = alphabeticGroups(filtered, displayName)

  return (
    <Drawer
      title={title}
      secondaryActionButton={onCancel && <button onClick={onCancel}>Cancel</button>}
      actionButton={<button onClick={onCreateNew}>+ Create new</button>}
    >
      {items.length > 0 && (
        <input
          type="text"
          className="picker-search"
          placeholder="Search…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
      )}

      {onClear && (
        <ul>
          <li className="picker-row picker-clear-row">
            <button onClick={onClear} aria-label="Clear" title="Clear the current selection">
              ✕
            </button>
            <span className="picker-row-name">No selection</span>
          </li>
        </ul>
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
                <li key={item.id} className="picker-row">
                  <button onClick={() => onSelect(item)} aria-label="Select" title="Select this one">
                    ✓
                  </button>
                  <span className="picker-row-name">{displayName(item)}</span>
                  <button onClick={() => onEdit(item)} aria-label="Edit" title="Edit this record">
                    ✎
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </Drawer>
  )
}

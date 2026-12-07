import { alphabeticGroups } from '../lib/alphabeticGroups'

/**
 * The unified picker-mode pattern — Select Exercise, Select Variation
 * (inside Edit Set), Select Location (inside Edit Variation). Checkmark
 * = "use this one for the thing I'm editing"; pencil = "go edit this
 * record's own page, leaving what I was editing on the back stack" —
 * these stay distinct here, unlike GroupedList's standalone screens
 * where they collapse into one action. See
 * docs/specs/0003-functional-requirements.md "List screens".
 */
interface SelectionPickerProps<T extends { id: string }> {
  title: string
  items: T[]
  displayName: (item: T) => string
  onSelect: (item: T) => void
  onEdit: (item: T) => void
  onCreateNew: () => void
  onCancel?: () => void
}

export function SelectionPicker<T extends { id: string }>({
  title,
  items,
  displayName,
  onSelect,
  onEdit,
  onCreateNew,
  onCancel,
}: SelectionPickerProps<T>) {
  const groups = alphabeticGroups(items, displayName)

  return (
    <div className="page">
      <div className="picker-header">
        <h1>{title}</h1>
        {onCancel && <button onClick={onCancel}>Cancel</button>}
      </div>
      <button onClick={onCreateNew}>+ Create new</button>
      {items.length === 0 ? (
        <p>There's nothing here yet.</p>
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
    </div>
  )
}

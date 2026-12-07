/**
 * Groups items by the first letter of their display name, sorted
 * alphabetically both within and across groups — the grouping/sort used
 * by every unified-list screen (Locations, Exercises, and the
 * Select-Exercise/Select-Variation/Select-Location pickers). Mirrors the
 * native app's `alphabeticOrdering`; see
 * docs/specs/0003-functional-requirements.md ("List screens").
 */
export function alphabeticGroups<T>(items: T[], displayName: (item: T) => string): [string, T[]][] {
  const sorted = [...items].sort((a, b) => displayName(a).localeCompare(displayName(b)))
  const groups = new Map<string, T[]>()
  for (const item of sorted) {
    const letter = displayName(item).charAt(0).toUpperCase() || '#'
    const list = groups.get(letter)
    if (list) {
      list.push(item)
    } else {
      groups.set(letter, [item])
    }
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
}

/**
 * RFC3339 timestamp using the viewer's actual local wall-clock time and
 * UTC offset — NOT `Date.prototype.toISOString()`, which always
 * normalizes to UTC ("Z"). The backend's week-boundary math (weekly
 * muscle volume, and the create-on-save "time" captured at draft-open)
 * needs the viewer's real offset to compute Sunday–Saturday correctly;
 * see docs/specs/0001-domain-model.md and the weekly-volume endpoint.
 */
export function nowWithLocalOffset(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')

  const offsetMinutes = -date.getTimezoneOffset()
  const sign = offsetMinutes >= 0 ? '+' : '-'
  const abs = Math.abs(offsetMinutes)
  const offset = `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`

  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${offset}`
  )
}

/**
 * `yyyy-MM-dd_HH-mm-ss` in local time — the filename timestamp format
 * the native app uses for Backup/Restore/Export CSV, see
 * docs/specs/0003-functional-requirements.md "Home".
 */
export function localTimestampForFilename(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`
  )
}

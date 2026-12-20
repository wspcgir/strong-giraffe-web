import { useEffect, useState, type ReactNode } from 'react'

interface DrawerProps {
  title: string
  /** Right-aligned slot next to the title (e.g. a picker's "Cancel"). */
  topBarActions?: ReactNode
  /**
   * Screen-specific drawer content (archived-filter toggle, Delete,
   * the Set's Locked switch, Home's Backup/Restore/CSV-export) — see
   * docs/specs/0003-functional-requirements.md "Drawer = screen-specific
   * actions, not global nav". Omit entirely (not an empty node) to hide
   * the hamburger icon — used by picker sub-screens, which have nothing
   * to put there now that the native sort-order picker turned out to be
   * dead code (see docs/tasks/0020-drawer-pattern-and-backup-restore.md).
   */
  drawerContent?: ReactNode
  /** Floating bottom-right button — the native app's FAB (e.g. "+ Create new", "Save"). */
  actionButton?: ReactNode
  children: ReactNode
}

/**
 * React equivalent of the native app's `ModalDrawerScaffold`: a title
 * bar, a floating action button pinned to the bottom-right corner, a
 * floating hamburger (opens the drawer) pinned to the bottom-left, and
 * the sliding drawer panel itself. Floating rather than a full-width bar
 * so on wide viewports both sit beside the centered content column
 * instead of under it.
 */
export function Drawer({ title, topBarActions, drawerContent, actionButton, children }: DrawerProps) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <>
      <div className="page scaffold-page">
        <div className="picker-header">
          <h1>{title}</h1>
          {topBarActions}
        </div>
        {children}
      </div>

      {drawerContent && (
        <div className="fab-slot fab-slot-left">
          <button className="hamburger-button" aria-label="Menu" onClick={() => setOpen(true)}>
            ☰
          </button>
        </div>
      )}

      {actionButton && <div className="fab-slot fab-slot-right">{actionButton}</div>}

      {open && drawerContent && (
        <div className="drawer-backdrop" onClick={() => setOpen(false)}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <button className="link-button" onClick={() => setOpen(false)}>
              Close
            </button>
            {drawerContent}
          </div>
        </div>
      )}
    </>
  )
}

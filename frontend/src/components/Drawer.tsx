import { useEffect, useState, type ReactNode } from 'react'

interface DrawerProps {
  title: string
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
  /**
   * Floating bottom-left button, shown in place of the hamburger when
   * there's no `drawerContent` to open — e.g. a picker's "Cancel".
   * Ignored if `drawerContent` is given (the hamburger takes that slot).
   */
  secondaryActionButton?: ReactNode
  /** Floating bottom-right button — the native app's FAB (e.g. "+ Create new", "Save"). */
  actionButton?: ReactNode
  /** Centered in the bottom bar — e.g. a swipeable view's page-indicator dots, always on screen regardless of scroll. */
  bottomBarCenter?: ReactNode
  children: ReactNode
}

/**
 * React equivalent of the native app's `ModalDrawerScaffold`: a title
 * bar, an action button pinned to the bottom-right corner, a hamburger
 * (opens the drawer) pinned to the bottom-left, and the sliding drawer
 * panel itself. On wide viewports both float beside the centered
 * content column with no visible bar; below the `.fab-bar` CSS
 * breakpoint, where the corners would overlap the content column, they
 * dock into a solid bottom bar instead — see index.css.
 */
export function Drawer({
  title,
  drawerContent,
  secondaryActionButton,
  actionButton,
  bottomBarCenter,
  children,
}: DrawerProps) {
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
        </div>
        {children}
      </div>

      {(drawerContent || secondaryActionButton || actionButton || bottomBarCenter) && (
        <div className="fab-bar">
          <div className="fab-slot">
            {drawerContent ? (
              <button className="hamburger-button" aria-label="Menu" onClick={() => setOpen(true)}>
                ☰
              </button>
            ) : (
              secondaryActionButton
            )}
          </div>
          {bottomBarCenter && <div className="fab-bar-center">{bottomBarCenter}</div>}
          <div className="fab-slot">{actionButton}</div>
        </div>
      )}

      {open && drawerContent && (
        <div className="drawer-backdrop" onClick={() => setOpen(false)}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            {drawerContent}
            <button onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </>
  )
}

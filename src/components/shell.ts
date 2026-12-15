import { createContext, useContext } from 'react'

/** Touches that start this close to the left edge belong to the drawer, never to Skip. */
export const DRAWER_EDGE_PX = 28

export type Shell = {
  /** Unread messages of friends. */
  attention: number
  drawerOpen: boolean
  toggleDrawer: () => void
  openSettings: () => void
  openPremium: () => void
  /** Friend requests and answers that were not looked at yet. */
  newNotices: number
  /** `anchor` is where the bell is. */
  openNotices: (anchor: DOMRect) => void
}

export const ShellContext = createContext<Shell | null>(null)

export function useShell(): Shell {
  const shell = useContext(ShellContext)
  if (!shell) throw new Error('useShell needs the app shell around it.')
  return shell
}

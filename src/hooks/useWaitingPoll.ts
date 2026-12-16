import { useEffect, useState } from 'react'
import { dailyPoll } from '../lib/dailyPoll.ts'
import { useStore } from './useStore.ts'

/** Most people are matched before this, and then nothing needs to appear. */
const REVEAL_AFTER_MS = 6_000
/** The numbers are fetched a little earlier, so that the poll opens complete. */
const FETCH_AFTER_MS = 4_500
/** Other people vote as well, so the bars keep moving while somebody waits. */
const REFRESH_MS = 25_000

/** Whether the poll may be shown now, for a search that began at `since`, or null without one. */
export function useWaitingPoll(since: number | null): boolean {
  const { available } = useStore(dailyPoll)
  /** The start of the search that has lasted long enough. */
  const [waited, setWaited] = useState<number | null>(null)
  useEffect(() => {
    if (since === null) return
    const left = (after: number) => Math.max(0, since + after - Date.now())
    let repeat: ReturnType<typeof setInterval> | undefined
    const fetching = setTimeout(() => {
      void dailyPoll.refresh()
      repeat = setInterval(() => {
        if (document.visibilityState === 'visible') void dailyPoll.refresh()
      }, REFRESH_MS)
    }, left(FETCH_AFTER_MS))
    const revealing = setTimeout(() => setWaited(since), left(REVEAL_AFTER_MS))
    return () => {
      clearTimeout(fetching)
      clearTimeout(revealing)
      clearInterval(repeat)
    }
  }, [since])
  return available && since !== null && waited === since
}

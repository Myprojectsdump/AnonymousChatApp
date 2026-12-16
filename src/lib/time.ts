const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** For lists: the time today, the weekday this week, otherwise the date. */
export function formatListTime(iso: string): string {
  const date = new Date(iso)
  if (date.toDateString() === new Date().toDateString()) return clock.format(date)
  return Date.now() - date.getTime() < 6 * DAY ? weekday.format(date) : day.format(date)
}

const fullDay = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

export function formatJoined(iso: string): string {
  return fullDay.format(new Date(iso))
}

export function formatLastSeen(iso: string): string {
  const age = Date.now() - Date.parse(iso)
  if (age < 2 * MINUTE) return 'Last seen just now'
  if (age < HOUR) return `Last seen ${relative.format(-Math.round(age / MINUTE), 'minute')}`
  if (age < DAY) return `Last seen ${relative.format(-Math.round(age / HOUR), 'hour')}`
  return `Last seen ${relative.format(-Math.round(age / DAY), 'day')}`
}

const untilFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })

/** The end of something in the next days: "Friday, 18 December at 3:10 PM". */
export function formatUntil(iso: string): string {
  return untilFormat.format(new Date(iso))
}

const monthName = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })

/** The heading that something from this moment belongs under. */
export function formatPeriod(iso: string): string {
  const date = new Date(iso)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  // Rounded, because a day is 23 or 25 hours long when the clocks change.
  const daysAgo = Math.ceil((today.getTime() - date.getTime()) / DAY - 1 / 24)
  if (daysAgo <= 0) return 'Today'
  if (daysAgo === 1) return 'Yesterday'
  if (daysAgo < 7) return 'Earlier this week'
  return monthName.format(date)
}

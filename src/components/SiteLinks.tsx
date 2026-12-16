/** The plain web pages about the app. They are ordinary pages, so these are ordinary links. */
const PAGES = [
  ['/anonymous-chat/', 'Anonymous chat'],
  ['/strangers-chat/', 'Talk to strangers'],
  ['/chitchat-alternative/', 'Chitchat alternative'],
  ['/encrypted-chat/', 'How encryption works'],
] as const

export function SiteLinks({ className = '' }: { className?: string }) {
  return (
    <nav aria-label="About this site" className={className}>
      <ul className="flex flex-wrap justify-center gap-x-4 text-xs text-ink-muted">
        {PAGES.map(([href, label]) => (
          <li key={href}>
            <a href={href} className="flex min-h-11 items-center rounded-lg hover:text-ink hover:underline">
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

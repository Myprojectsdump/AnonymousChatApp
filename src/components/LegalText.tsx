import type { LegalDocument } from '../content/legal.ts'

export function LegalText({ document, focus = null }: { document: LegalDocument; focus?: string | null }) {
  return (
    <div className="text-sm">
      <p className="text-ink-muted">Last updated {document.updated}</p>
      {document.sections.map(({ heading, paragraphs }) => (
        <section
          key={heading}
          // Opened from the summary: start reading at that section.
          ref={heading === focus ? (section) => section?.scrollIntoView({ block: 'start' }) : undefined}
          className={`mt-4 scroll-mt-32 ${heading === focus ? 'rounded-xl bg-violet/15 p-3' : ''}`}
        >
          <h3 className="font-semibold">{heading}</h3>
          {paragraphs.map((paragraph) => (
            <p key={paragraph} className="mt-1.5 leading-relaxed text-ink-muted">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
    </div>
  )
}

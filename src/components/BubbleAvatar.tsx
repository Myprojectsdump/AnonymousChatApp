import { useId } from 'react'
import { BUBBLE_BODIES, INK } from './art/bodies.ts'

/** Body colours, each light enough for the dark eyes to read clearly. */
const COLORS = ['#9b7bff', '#22d3ee', '#34d399', '#fbbf24', '#fb7185', '#c084fc', '#fb923c', '#60a5fa']

type Eyes = { gap: number; radius: number; y: number; lids: boolean }
const EYES: readonly Eyes[] = [
  { gap: 10, radius: 4, y: 27, lids: false },
  { gap: 7, radius: 4.5, y: 25, lids: false },
  { gap: 12, radius: 3.5, y: 29, lids: false },
  { gap: 9, radius: 4.5, y: 28, lids: true },
]

/** FNV-1a. The seed may come from a stranger, so it is only ever hashed, never rendered. */
function hash(seed: string): number {
  let value = 0x811c9dc5
  for (let i = 0; i < seed.length; i++) {
    value ^= seed.charCodeAt(i)
    value = Math.imul(value, 0x01000193)
  }
  return value >>> 0
}

type BubbleAvatarProps = {
  seed: string
  className?: string
  /** Mirrors the bubble so that two characters can face each other. */
  flipped?: boolean
  /** Makes the eyes look from side to side, as if searching. */
  looking?: boolean
  /** Winks and smiles instead of the plain eyes. */
  cheerful?: boolean
  headphones?: boolean
  /** Three little strokes of excitement beside the head. */
  excited?: boolean
}

/** A person's face in the app: a speech bubble with eyes, always the same for the same seed. */
export function BubbleAvatar({
  seed,
  className = '',
  flipped = false,
  looking = false,
  cheerful = false,
  headphones = false,
  excited = false,
}: BubbleAvatarProps) {
  const clipId = useId()
  const value = hash(seed)
  const color = COLORS[value % COLORS.length]
  const body = BUBBLE_BODIES[(value >>> 4) % BUBBLE_BODIES.length]
  const eyes = EYES[(value >>> 8) % EYES.length] ?? { gap: 10, radius: 4, y: 27, lids: false }

  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden
      className={`shrink-0 overflow-visible ${flipped ? '-scale-x-100' : ''} ${className}`}
    >
      <path d={body} fill={color} />
      {cheerful ? (
        <g fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round">
          <circle cx="23" cy="26" r="4.2" fill={INK} stroke="none" />
          <path d="M36.5 27q4.5-5.5 9 0M27 36q5 5 10 0" />
          <g fill="#ff5d8f" fillOpacity=".45" stroke="none">
            <ellipse cx="17" cy="34" rx="4" ry="2.5" />
            <ellipse cx="47" cy="34" rx="4" ry="2.5" />
          </g>
        </g>
      ) : (
        <g className={looking ? 'animate-look' : undefined} fill={INK}>
          {[32 - eyes.gap, 32 + eyes.gap].map((x) => (
            <g key={x}>
              <clipPath id={`${clipId}-${x}`}>
                <rect
                  x={x - eyes.radius}
                  y={eyes.lids ? eyes.y - 0.5 : eyes.y - eyes.radius}
                  width={eyes.radius * 2}
                  height={eyes.radius * 2}
                />
              </clipPath>
              <circle cx={x} cy={eyes.y} r={eyes.radius} clipPath={`url(#${clipId}-${x})`} />
            </g>
          ))}
        </g>
      )}
      {headphones && (
        <g>
          <path d="M5 29C5-5 59-5 59 29" fill="none" stroke="#d9ccff" strokeWidth="4.5" strokeLinecap="round" />
          <rect x="-2" y="22" width="11" height="20" rx="5.5" fill="#7c4dff" />
          <rect x="55" y="22" width="11" height="20" rx="5.5" fill="#7c4dff" />
        </g>
      )}
      {excited && (
        <path d="M62 5l4-8M69 12l8-5M72 21l9-1" fill="none" stroke="#ffc94d" strokeWidth="3" strokeLinecap="round" />
      )}
    </svg>
  )
}

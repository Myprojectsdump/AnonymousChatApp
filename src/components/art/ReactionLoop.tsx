import { useId, type ReactNode } from 'react'
import './art.css'
import { INK } from './bodies.ts'
import { At, Character, HEART, SPARK, STAR, type CharacterLook } from './Character.tsx'
import { useArtPause } from './useArtPause.ts'

type Backdrop = 'rays' | 'hearts' | 'confetti' | 'stripes' | 'rings' | 'rain' | 'night' | 'notes'
type Prop = 'hand' | 'tears' | 'sweat' | 'boom' | 'crown' | 'question' | 'headphones'

type Scene = {
  /** Background, then the backdrop's own colour. */
  ground: string
  accent: string
  backdrop: Backdrop
  look: CharacterLook
  motion: string
  prop?: Prop
}

const SCENES: Record<string, Scene> = {
  'laugh-tears': { ground: '#0e7490', accent: '#22d3ee', backdrop: 'rain', look: { color: '#fbbf24', body: 2, eyes: 'happy', mouth: 'grin' }, motion: 'a-laugh', prop: 'tears' },
  'laugh-loud': { ground: '#b45309', accent: '#f59e0b', backdrop: 'rays', look: { color: '#fde047', body: 0, eyes: 'happy', mouth: 'grin' }, motion: 'a-bounce' },
  'laugh-dead': { ground: '#334155', accent: '#64748b', backdrop: 'stripes', look: { color: '#e2e8f0', body: 1, eyes: 'crosses', mouth: 'grin' }, motion: 'a-topple' },
  'laugh-stop': { ground: '#9d174d', accent: '#db2777', backdrop: 'stripes', look: { color: '#fda4af', body: 3, eyes: 'closed', mouth: 'grin', blush: true }, motion: 'a-laugh' },
  'love-aww': { ground: '#9f1239', accent: '#fb7185', backdrop: 'hearts', look: { color: '#fecdd3', body: 2, eyes: 'happy', mouth: 'smile', blush: true }, motion: 'a-sway' },
  'love-heart': { ground: '#be185d', accent: '#f472b6', backdrop: 'rings', look: { color: '#fbcfe8', body: 0, eyes: 'hearts', mouth: 'smile' }, motion: 'a-pulse' },
  'love-send': { ground: '#6d28d9', accent: '#f0abfc', backdrop: 'hearts', look: { color: '#c4b5fd', body: 3, eyes: 'wink', mouth: 'smile' }, motion: 'a-nod' },
  'love-shy': { ground: '#a21caf', accent: '#e879f9', backdrop: 'hearts', look: { color: '#fb923c', body: 1, eyes: 'side', mouth: 'wavy', blush: true }, motion: 'a-sway' },
  'shock-what': { ground: '#1d4ed8', accent: '#60a5fa', backdrop: 'rings', look: { color: '#93c5fd', body: 1, eyes: 'wide', mouth: 'flat' }, motion: 'a-float', prop: 'question' },
  'shock-noway': { ground: '#5b21b6', accent: '#8b5cf6', backdrop: 'rays', look: { color: '#22d3ee', body: 0, eyes: 'wide', mouth: 'oh' }, motion: 'a-shake' },
  'shock-mind': { ground: '#c2410c', accent: '#fb923c', backdrop: 'rays', look: { color: '#a5b4fc', body: 2, eyes: 'wide', mouth: 'oh' }, motion: 'a-shake', prop: 'boom' },
  'shock-twist': { ground: '#115e59', accent: '#2dd4bf', backdrop: 'stripes', look: { color: '#fde68a', body: 3, eyes: 'wide', mouth: 'oh' }, motion: 'a-bounce' },
  'vibe-music': { ground: '#4338ca', accent: '#a5b4fc', backdrop: 'notes', look: { color: '#34d399', body: 0, eyes: 'happy', mouth: 'smile' }, motion: 'a-nod', prop: 'headphones' },
  'vibe-chill': { ground: '#0369a1', accent: '#38bdf8', backdrop: 'rings', look: { color: '#67e8f9', body: 1, eyes: 'shades', mouth: 'smile' }, motion: 'a-sway' },
  'vibe-nod': { ground: '#3f6212', accent: '#84cc16', backdrop: 'stripes', look: { color: '#bef264', body: 2, eyes: 'closed', mouth: 'smile' }, motion: 'a-nod' },
  'vibe-night': { ground: '#1e1b4b', accent: '#c7d2fe', backdrop: 'night', look: { color: '#818cf8', body: 3, eyes: 'half', mouth: 'smile' }, motion: 'a-float' },
  'palm-classic': { ground: '#475569', accent: '#64748b', backdrop: 'stripes', look: { color: '#fbbf24', body: 0, eyes: 'closed', mouth: 'flat' }, motion: 'a-slump', prop: 'hand' },
  'palm-bruh': { ground: '#78350f', accent: '#b45309', backdrop: 'rings', look: { color: '#fdba74', body: 1, eyes: 'half', mouth: 'flat' }, motion: 'a-float' },
  'palm-again': { ground: '#1e3a8a', accent: '#60a5fa', backdrop: 'rain', look: { color: '#93c5fd', body: 2, eyes: 'closed', mouth: 'frown' }, motion: 'a-slump' },
  'palm-cant': { ground: '#7f1d1d', accent: '#dc2626', backdrop: 'stripes', look: { color: '#fca5a5', body: 3, eyes: 'half', mouth: 'wavy' }, motion: 'a-slump', prop: 'sweat' },
  'hype-go': { ground: '#b91c1c', accent: '#f97316', backdrop: 'rays', look: { color: '#fde047', body: 1, eyes: 'stars', mouth: 'grin' }, motion: 'a-bounce' },
  'hype-yes': { ground: '#047857', accent: '#34d399', backdrop: 'rays', look: { color: '#a7f3d0', body: 2, eyes: 'happy', mouth: 'grin' }, motion: 'a-bounce' },
  'hype-party': { ground: '#312e81', accent: '#fbbf24', backdrop: 'confetti', look: { color: '#fb7185', body: 0, eyes: 'stars', mouth: 'grin' }, motion: 'a-sway' },
  'hype-legend': { ground: '#92400e', accent: '#fbbf24', backdrop: 'confetti', look: { color: '#fcd34d', body: 3, eyes: 'shades', mouth: 'smile' }, motion: 'a-float', prop: 'crown' },
}

const COLUMNS = [12, 36, 60, 84, 108, 132, 152] as const

function BackdropShapes({ kind, color }: { kind: Backdrop; color: string }) {
  switch (kind) {
    case 'rays':
      return (
        <g transform="translate(80 54)">
          <g className="a-spin">
            {/* An invisible circle keeps the rotation centred on the character. */}
            <circle r="130" fill="none" />
            {Array.from({ length: 12 }, (_, i) => (
              <path key={i} d="M0 0L-17-128h34z" fill={color} fillOpacity=".4" transform={`rotate(${i * 30})`} />
            ))}
          </g>
        </g>
      )
    case 'stripes':
      return (
        <g className="a-slide">
          {Array.from({ length: 16 }, (_, i) => (
            <path key={i} d={`M${i * 20 - 60} 120l60-120h10l-60 120z`} fill={color} fillOpacity=".35" />
          ))}
        </g>
      )
    case 'rings':
      return [0, 0.7, 1.4].map((delay) => (
        <circle key={delay} cx="80" cy="54" r="70" fill="none" stroke={color} strokeWidth="5" className="a-ring" style={{ animationDelay: `${delay}s` }} />
      ))
    case 'hearts':
      return COLUMNS.map((x, i) => (
        <At key={x} x={x} y={28 + ((i * 37) % 66)} scale={1.4 + (i % 3) * 0.5} className="a-rise" delay={i * 0.31}>
          <path d={HEART} fill={color} />
        </At>
      ))
    case 'rain':
      return COLUMNS.flatMap((x, i) =>
        [10, 58].map((y) => (
          <At key={`${x}${y}`} x={x + (y === 58 ? 10 : 0)} y={y + (i % 3) * 8} scale={1.4} className="a-fall" delay={(i * 0.23 + y * 0.01) % 1.5}>
            <path d="M0-5V5" stroke={color} strokeWidth="2" strokeLinecap="round" />
          </At>
        )),
      )
    case 'confetti':
      return COLUMNS.flatMap((x, i) =>
        [6, 46, 84].map((y, row) => (
          <At key={`${x}${y}`} x={x + row * 5} y={y} scale={1.3} className="a-fall" delay={(i * 0.37 + row * 0.5) % 1.5}>
            <rect x="-3" y="-2" width="6" height="4" rx="1" fill={['#fbbf24', '#22d3ee', '#fb7185', '#34d399'][(i + row) % 4]} transform={`rotate(${i * 40})`} />
          </At>
        )),
      )
    case 'night':
      return (
        <>
          <path d="M140 12a15 15 0 1 0 9 22 13 13 0 0 1-9-22z" fill="#fde68a" />
          {COLUMNS.map((x, i) => (
            <At key={x} x={x} y={12 + ((i * 29) % 80)} scale={0.6 + (i % 2) * 0.3} className="a-twinkle" delay={i * 0.28}>
              <path d={SPARK} fill={color} />
            </At>
          ))}
        </>
      )
    case 'notes':
      return COLUMNS.map((x, i) => (
        <At key={x} x={x} y={30 + ((i * 41) % 62)} scale={1.6} className="a-rise" delay={i * 0.31}>
          <path d="M-1 3V-5l5-1.5V1.5" fill="none" stroke={color} strokeWidth="1.6" />
          <circle cx="-2.7" cy="3" r="2" fill={color} />
          <circle cx="2.3" cy="1.5" r="2" fill={color} />
        </At>
      ))
  }
}

const PROPS: Record<Prop, ReactNode> = {
  hand: (
    <g className="a-facepalm">
      <path
        d="M20 30c-3-5 1-8 4-6l3 2-1-9c0-3 4-3 4.5 0l1 7 .5-9c.2-3 4.5-3 4.5 0v9l2-7c.8-3 5-2 4.3 1L41 30c-1 8-4 12-10 12-5 0-8-5-11-12z"
        fill="#fde68a"
        stroke={INK}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </g>
  ),
  tears: [13, 51].map((x, i) => (
    <At key={x} x={x} y={28} className="a-fall" delay={i * 0.4}>
      <path d="M0-4C2.6-.6 3.4 1 3.4 2.4a3.4 3.4 0 0 1-6.8 0C-3.4 1-2.6-.6 0-4z" fill="#e0f2fe" />
    </At>
  )),
  sweat: (
    <At x={52} y={12} className="a-fall">
      <path d="M0-4C2.6-.6 3.4 1 3.4 2.4a3.4 3.4 0 0 1-6.8 0C-3.4 1-2.6-.6 0-4z" fill="#e0f2fe" />
    </At>
  ),
  boom: Array.from({ length: 7 }, (_, i) => {
    const angle = -Math.PI * (0.1 + i * 0.133)
    return (
      <At key={i} x={32} y={8} className="a-burst" delay={(i % 2) * 0.2} style={{ ['--x' as string]: `${Math.cos(angle) * 30}px`, ['--y' as string]: `${Math.sin(angle) * 18}px` }}>
        <path d={STAR} fill="#fde047" />
      </At>
    )
  }),
  crown: (
    <g className="a-pulse">
      <path d="M20 8l-3-13 8 6 7-9 7 9 8-6-3 13z" fill="#fbbf24" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
    </g>
  ),
  question: (
    <At x={54} y={4} scale={1.2} className="a-dots">
      <path d="M-3-4c0-5 7-5 7-.5C4-1.5.5-1.5.5 2" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx=".5" cy="6" r="1.6" fill="#fff" />
    </At>
  ),
  headphones: (
    <>
      <path d="M7 27C6-3 58-3 57 27" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      <rect x="2" y="20" width="9" height="15" rx="4" fill={INK} />
      <rect x="53" y="20" width="9" height="15" rx="4" fill={INK} />
    </>
  ),
}

/** A looping reaction card: a scene, a character acting it out, and the caption. */
export function ReactionLoop({ gifId, label, className = '' }: { gifId: string; label: string; className?: string }) {
  const ref = useArtPause()
  const clipId = useId()
  const scene = Object.hasOwn(SCENES, gifId) ? SCENES[gifId] : undefined
  // Unknown ids get a plain card. A web address sent along is never loaded, because that
  // would reveal this person's IP address to a server of the sender's choosing.
  const { ground, accent, backdrop, look, motion, prop } = scene ?? {
    ground: '#1e293b',
    accent: '#475569',
    backdrop: 'rings' as const,
    look: { color: '#94a3b8', eyes: 'dots' as const },
    motion: 'a-float',
  }
  return (
    <svg ref={ref} viewBox="0 0 160 120" role="img" aria-label={`Reaction: ${label}`} className={`art ${className}`}>
      <clipPath id={clipId}>
        <rect width="160" height="120" rx="12" />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        <rect width="160" height="120" fill={ground} />
        <BackdropShapes kind={backdrop} color={accent} />
        <g transform="translate(42 14) scale(1.18)">
          <Character {...look} motion={motion}>
            {prop && PROPS[prop]}
          </Character>
        </g>
        <text
          x="80"
          y="109"
          textAnchor="middle"
          fill="#fff"
          stroke={INK}
          strokeWidth="5"
          strokeLinejoin="round"
          paintOrder="stroke"
          fontFamily="var(--font-display)"
          fontWeight="700"
          fontSize={label.length > 14 ? 14 : 19}
        >
          {label.length > 26 ? `${label.slice(0, 25)}…` : label}
        </text>
      </g>
    </svg>
  )
}

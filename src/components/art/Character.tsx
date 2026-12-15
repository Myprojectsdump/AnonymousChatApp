import type { CSSProperties, ReactNode } from 'react'
import { BUBBLE_BODIES, INK } from './bodies.ts'

export const HEART = 'M0 4.6C-6-.2-4.6-5-1.8-5 -.7-5 0-3.9 0-3.2 0-3.9.7-5 1.8-5 4.6-5 6-.2 0 4.6z'
export const STAR = 'M0-6l1.8 3.9 4.2.5-3.1 2.9.8 4.2L0 3.4l-3.7 2.1.8-4.2L-6-1.6l4.2-.5z'
export const SPARK = 'M0-6C.6-1.6 1.6-.6 6 0 1.6.6.6 1.6 0 6-.6 1.6-1.6.6-6 0-1.6-.6-.6-1.6 0-6z'

/** Places a small shape, with its animation applied inside so the two transforms do not clash. */
export function At({
  x,
  y,
  scale = 1,
  className,
  delay = 0,
  style,
  children,
}: {
  x: number
  y: number
  scale?: number
  className?: string
  delay?: number
  style?: CSSProperties
  children: ReactNode
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g className={className} style={{ animationDelay: `${delay}s`, ...style }}>
        {children}
      </g>
    </g>
  )
}

export type Eyes =
  | 'dots' | 'happy' | 'hearts' | 'wide' | 'closed' | 'half' | 'shades' | 'wink' | 'side' | 'crosses' | 'stars'
export type Mouth = 'none' | 'smile' | 'grin' | 'oh' | 'flat' | 'frown' | 'wavy'

const LEFT = 23
const RIGHT = 41
const EYE_Y = 25
const line = { fill: 'none', stroke: INK, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function EyePair({ eyes }: { eyes: Eyes }) {
  const both = (draw: (x: number) => ReactNode) => [LEFT, RIGHT].map((x) => <g key={x}>{draw(x)}</g>)
  switch (eyes) {
    case 'dots':
      return <g className="a-blink">{both((x) => <circle cx={x} cy={EYE_Y} r="4" fill={INK} />)}</g>
    case 'side':
      return <g className="a-look">{both((x) => <circle cx={x} cy={EYE_Y} r="4" fill={INK} />)}</g>
    case 'happy':
      return both((x) => <path d={`M${x - 4.5} ${EYE_Y + 2}q4.5-7 9 0`} {...line} />)
    case 'closed':
      return both((x) => <path d={`M${x - 4.5} ${EYE_Y}q4.5 5 9 0`} {...line} />)
    case 'crosses':
      return both((x) => <path d={`M${x - 3.5} ${EYE_Y - 3.5}l7 7m0-7l-7 7`} {...line} />)
    case 'half':
      return both((x) => <path d={`M${x - 5} ${EYE_Y}h10a5 5 0 0 1-10 0z`} fill={INK} />)
    case 'wide':
      return both((x) => (
        <>
          <circle cx={x} cy={EYE_Y} r="7" fill="#fff" />
          <circle cx={x} cy={EYE_Y} r="2.6" fill={INK} className="a-shake" />
        </>
      ))
    case 'hearts':
      return both((x) => (
        <At x={x} y={EYE_Y} scale={1.5} className="a-pulse">
          <path d={HEART} fill="#e11d48" />
        </At>
      ))
    case 'stars':
      return both((x) => (
        <At x={x} y={EYE_Y} scale={1.15} className="a-pulse">
          <path d={STAR} fill="#fff" />
        </At>
      ))
    case 'wink':
      return (
        <>
          <circle cx={LEFT} cy={EYE_Y} r="4" fill={INK} />
          <path d={`M${RIGHT - 4.5} ${EYE_Y + 1}q4.5-5 9 0`} {...line} />
        </>
      )
    case 'shades':
      return (
        <g className="a-drop">
          <path d="M12 20h40v3H12z" fill={INK} />
          <path d="M14 21h15v5a7 7 0 0 1-15 0zM35 21h15v5a7 7 0 0 1-15 0z" fill={INK} />
          <path d="M17 24l4-2M38 24l4-2" stroke="#fff" strokeOpacity=".7" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )
  }
}

function MouthShape({ mouth }: { mouth: Mouth }) {
  switch (mouth) {
    case 'none':
      return null
    case 'smile':
      return <path d="M26 35q6 5.5 12 0" {...line} />
    case 'grin':
      return (
        <>
          <path d="M23 33h18a9 9 0 0 1-18 0z" fill={INK} />
          <path d="M27.5 39.5a5.5 5.5 0 0 1 9 0 9 9 0 0 1-9 0z" fill="#fb7185" />
        </>
      )
    case 'oh':
      return <ellipse cx="32" cy="38" rx="4" ry="5" fill={INK} className="a-pulse" />
    case 'flat':
      return <path d="M26 37h12" {...line} />
    case 'frown':
      return <path d="M26 39q6-5.5 12 0" {...line} />
    case 'wavy':
      return <path d="M24 37q2.7-4 5.3 0t5.4 0 5.3 0" {...line} />
  }
}

export type CharacterLook = {
  color: string
  body?: 0 | 1 | 2 | 3
  eyes: Eyes
  mouth?: Mouth
  blush?: boolean
}

/** The app's speech-bubble person with an expression. Draw inside a 64 x 64 viewBox. */
export function Character({
  color,
  body = 0,
  eyes,
  mouth = 'none',
  blush = false,
  motion,
  children,
}: CharacterLook & { motion?: string; children?: ReactNode }) {
  return (
    <g className={motion}>
      <path d={BUBBLE_BODIES[body]} fill={color} />
      {blush && (
        <g fill="#e11d48" fillOpacity=".4" className="a-pulse">
          <ellipse cx="17" cy="33" rx="4.5" ry="2.8" />
          <ellipse cx="47" cy="33" rx="4.5" ry="2.8" />
        </g>
      )}
      <EyePair eyes={eyes} />
      <MouthShape mouth={mouth} />
      {children}
    </g>
  )
}

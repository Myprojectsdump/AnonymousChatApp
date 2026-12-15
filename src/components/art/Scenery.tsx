/** Original night scenes behind the app. Decorative only, so hidden from screen readers. */
import { useId } from 'react'
import './art.css'
import { At, SPARK } from './Character.tsx'
import { Astronaut, SittingCat } from './Pals.tsx'

type Building = readonly [x: number, width: number, height: number]

const FAR: readonly Building[] = [[-6, 34, 46], [34, 22, 64], [60, 30, 38], [236, 26, 44], [268, 34, 70], [306, 24, 50], [334, 34, 62]]
const NEAR: readonly Building[] = [[-4, 26, 30], [26, 34, 44], [64, 22, 26], [258, 24, 30], [286, 32, 46], [322, 44, 34]]

/** Every window has a fixed place, so the city does not change between renders. */
function City({ buildings, base, fill, light }: { buildings: readonly Building[]; base: number; fill: string; light: string }) {
  return buildings.map(([x, width, height], index) => (
    <g key={x}>
      <rect x={x} y={base - height} width={width} height={height + 40} rx="2" fill={fill} />
      {Array.from({ length: Math.floor((height - 8) / 11) * Math.floor((width - 6) / 8) }, (_, i) => {
        const columns = Math.floor((width - 6) / 8)
        if ((i * 7 + index * 5) % 4 === 0 || (i + index) % 3 === 1) return null
        return (
          <rect
            key={i}
            x={x + 5 + (i % columns) * 8}
            y={base - height + 7 + Math.floor(i / columns) * 11}
            width="3.4"
            height="5"
            rx=".6"
            fill={light}
            opacity={(i + index) % 2 ? 0.9 : 0.45}
          />
        )
      })}
    </g>
  ))
}

const PUFFS = [[0, 0, 26], [28, -12, 30], [60, -2, 26], [88, 6, 18], [-24, 8, 16]] as const

function Cloud({ x, y, scale = 1, fill, opacity = 1 }: { x: number; y: number; scale?: number; fill: string; opacity?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill={fill} opacity={opacity}>
      {PUFFS.map(([cx, cy, r]) => (
        <circle key={cx} cx={cx} cy={cy} r={r} />
      ))}
      <rect x="-40" y="0" width="146" height="24" rx="12" />
    </g>
  )
}

function Stars({ places }: { places: readonly (readonly [x: number, y: number, size: number, color?: string])[] }) {
  return places.map(([x, y, size, color = '#c9bcff'], index) => (
    <At key={index} x={x} y={y} scale={size} className="a-twinkle" delay={index * 0.45}>
      <path d={SPARK} fill={color} />
    </At>
  ))
}

/** The welcome picture: somebody friendly above a sleeping city. */
export function WelcomeScene({ className = '' }: { className?: string }) {
  const id = useId()
  return (
    // Wider than most places need, so a low, wide frame shows more city instead of cutting heads off.
    <svg viewBox="-200 0 760 190" preserveAspectRatio="xMidYMax slice" aria-hidden className={`art overflow-hidden! ${className}`}>
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0f0e24" />
          <stop offset=".6" stopColor="#2a1d63" />
          <stop offset="1" stopColor="#4b2f9c" />
        </linearGradient>
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#15152b" stopOpacity="0" />
          <stop offset="1" stopColor="#15152b" />
        </linearGradient>
        <mask id={`${id}m`}>
          <circle cx="306" cy="42" r="20" fill="#fff" />
          <circle cx="296" cy="36" r="18" fill="#000" />
        </mask>
      </defs>
      <rect x="-200" width="760" height="190" fill={`url(#${id}s)`} />
      <circle cx="306" cy="42" r="20" fill="#fdf3d8" mask={`url(#${id}m)`} />
      <Stars places={[[78, 34, 1.3, '#ffd166'], [38, 62, 0.8, '#7dd3fc'], [246, 26, 0.6], [270, 84, 0.7], [118, 22, 0.5], [336, 86, 0.6, '#ffd166'], [-60, 48, 0.9], [-140, 84, 0.7, '#ffd166'], [420, 34, 0.8, '#7dd3fc'], [500, 72, 1]]} />
      <Cloud x={20} y={122} scale={0.95} fill="#5b3fc4" opacity={0.6} />
      <Cloud x={282} y={116} scale={1} fill="#5b3fc4" opacity={0.6} />
      <Cloud x={-150} y={128} scale={1.1} fill="#5b3fc4" opacity={0.6} />
      <Cloud x={440} y={126} scale={1.1} fill="#5b3fc4" opacity={0.6} />
      {[-356, 0, 356].map((x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <City buildings={FAR} base={170} fill="#2b2061" light="#a78bfa" />
        </g>
      ))}
      <Cloud x={-4} y={160} scale={0.8} fill="#6d4be0" opacity={0.55} />
      <Cloud x={304} y={158} scale={0.8} fill="#6d4be0" opacity={0.55} />
      {[-356, 0, 356].map((x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <City buildings={NEAR} base={182} fill="#17133a" light="#ffc46b" />
        </g>
      ))}
      <g transform="translate(126 34) scale(1.02)">
        <Astronaut />
      </g>
      <rect x="-200" y="150" width="760" height="40" fill={`url(#${id}f)`} />
    </svg>
  )
}

/** A cat on a roof at dusk, under the full terms. */
export function RooftopScene({ className = '' }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 360 130" preserveAspectRatio="xMidYMax slice" aria-hidden className={`art overflow-hidden! ${className}`}>
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#15152b" />
          <stop offset=".35" stopColor="#4a2a86" />
          <stop offset=".75" stopColor="#b0529f" />
          <stop offset="1" stopColor="#f08a7b" />
        </linearGradient>
      </defs>
      <rect width="360" height="130" fill={`url(#${id}s)`} />
      <Stars places={[[60, 22, 0.6], [196, 16, 0.7, '#ffd9b0'], [300, 24, 0.6]]} />
      <Cloud x={210} y={62} scale={0.7} fill="#e58bb4" opacity={0.45} />
      <City buildings={FAR.map(([x, w, h]) => [x, w, h * 0.8] as const)} base={118} fill="#5c2f80" light="#ffd08a" />
      <City buildings={NEAR.map(([x, w, h]) => [x, w, h * 1.1] as const)} base={130} fill="#2a1a52" light="#ffb35c" />
      <path d="M92 112h150v18H92z" fill="#1a1236" />
      <path d="M84 106h166v8H84z" fill="#241848" />
      <g transform="translate(136 36) scale(.72)">
        <SittingCat />
      </g>
    </svg>
  )
}

const TREES = [[26, 214, 1.5], [62, 226, 1.1], [98, 232, 0.8], [690, 226, 1], [724, 216, 1.5], [766, 226, 1.2], [560, 236, 0.7]] as const

/** Hills and fir trees along the bottom edge of quiet screens. */
export function HillScene({ className = '', cat = false }: { className?: string; cat?: boolean }) {
  const id = useId()
  return (
    <svg viewBox="0 0 800 260" preserveAspectRatio="xMidYMax slice" aria-hidden className={`art pointer-events-none overflow-hidden! mask-linear-180 mask-linear-from-65% mask-linear-to-100% ${className}`}>
      <defs>
        <radialGradient id={`${id}g`} cx=".5" cy="1" r=".75">
          <stop offset="0" stopColor="#8b5cf6" stopOpacity=".75" />
          <stop offset=".5" stopColor="#5b35c9" stopOpacity=".32" />
          <stop offset="1" stopColor="#5b35c9" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4a2fa8" />
          <stop offset="1" stopColor="#24195a" />
        </linearGradient>
      </defs>
      <rect width="800" height="260" fill={`url(#${id}g)`} />
      <Cloud x={70} y={142} scale={1} fill="#5a3cc0" opacity={0.5} />
      <Cloud x={330} y={166} scale={0.7} fill="#6d4be0" opacity={0.3} />
      <Cloud x={650} y={134} scale={1.15} fill="#5a3cc0" opacity={0.5} />
      <Stars places={[[180, 92, 1], [420, 66, 0.8, '#ffd166'], [520, 106, 0.7], [610, 60, 1], [300, 110, 0.6]]} />
      <path d="M0 196q130-52 270-10t270-14 260 10v78H0z" fill={`url(#${id}h)`} />
      <path d="M0 226q160-40 330-8t470-18v60H0z" fill="#1b1445" />
      {TREES.map(([x, y, scale]) => (
        <path
          key={x}
          transform={`translate(${x} ${y}) scale(${scale})`}
          d="M0-62L13-40H7l12 18h-8l13 20H3v8h-6v-8h-21l13-20h-8L-7-40h-6z"
          fill="#100c2c"
        />
      ))}
      {cat && (
        <g transform="translate(470 168) scale(.5)">
          <SittingCat />
        </g>
      )}
      <path d="M0 248q200-22 400-6t400-8v26H0z" fill="#0d0d1c" />
    </svg>
  )
}

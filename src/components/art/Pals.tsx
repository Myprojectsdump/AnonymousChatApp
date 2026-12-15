/** The app's own little cast. All drawn for Amaze Chat; nothing is loaded from elsewhere. */
import type { ReactNode } from 'react'
import './art.css'
import { At, HEART, SPARK } from './Character.tsx'

const LINE = '#1d1740'
const FUR = '#efe6ff'
const FUR_SHADE = '#cdbcf6'
const stroke = { fill: 'none', stroke: LINE, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function Frame({ box, className = '', children }: { box: string; className?: string; children: ReactNode }) {
  return (
    <svg viewBox={box} aria-hidden className={`art ${className}`}>
      {children}
    </svg>
  )
}

function Sparks({ places }: { places: readonly (readonly [x: number, y: number, scale: number])[] }) {
  return places.map(([x, y, scale], i) => (
    <At key={i} x={x} y={y} scale={scale} className="a-twinkle" delay={i * 0.5}>
      <path d={SPARK} fill="#ffd166" />
    </At>
  ))
}

/** Drawn in a 108 x 126 box. */
export function Astronaut() {
  return (
    <g className="a-float">
      {/* legs */}
      <path d="M34 98q-12 4-14 16h24l8-14zM74 98q12 4 14 16H64l-8-14z" fill="#d6c8fb" />
      <path d="M16 112h28a5 5 0 0 1 0 12H20a6 6 0 0 1-4-12zM92 112H64a5 5 0 0 0 0 12h24a6 6 0 0 0 4-12z" fill="#8b6cf0" />
      {/* arms */}
      <path d="M34 78q-12 6-12 20" fill="none" stroke="#e6dcff" strokeWidth="13" strokeLinecap="round" />
      <g className="a-wave">
        <path d="M76 80q14-2 18-18" fill="none" stroke="#e6dcff" strokeWidth="13" strokeLinecap="round" />
        <circle cx="95" cy="57" r="8" fill="#8b6cf0" />
      </g>
      <circle cx="22" cy="100" r="7.5" fill="#8b6cf0" />
      {/* body */}
      <rect x="29" y="68" width="50" height="42" rx="18" fill="#f5f0ff" />
      <rect x="42" y="84" width="24" height="15" rx="5" fill="#b9a4f7" />
      <circle cx="49" cy="91.5" r="2.6" fill="#22d3ee" />
      <circle cx="58" cy="91.5" r="2.6" fill="#ff7ab8" />
      {/* helmet */}
      <path d="M22 40C22 14 36 4 54 4s32 10 32 36-14 34-32 34-32-8-32-34z" fill="#f5f0ff" />
      <path d="M30 41c0-18 9-26 24-26s24 8 24 26-9 24-24 24-24-6-24-24z" fill="#17133a" />
      <path d="M36 32q2-9 11-11" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M39 43q4.5-6 9 0M60 43q4.5-6 9 0" fill="none" stroke="#e6dcff" strokeWidth="3" strokeLinecap="round" />
      <path d="M49 50q5 5 10 0" fill="none" stroke="#e6dcff" strokeWidth="3" strokeLinecap="round" />
      <g fill="#ff7ab8" fillOpacity=".75">
        <ellipse cx="39" cy="50" rx="3.6" ry="2.2" />
        <ellipse cx="69" cy="50" rx="3.6" ry="2.2" />
      </g>
      {/* headphones */}
      <path d="M20 36C20 10 36 0 54 0s34 10 34 36" fill="none" stroke="#8b6cf0" strokeWidth="5" strokeLinecap="round" />
      <rect x="13" y="30" width="13" height="23" rx="6.5" fill="#7c4dff" />
      <rect x="82" y="30" width="13" height="23" rx="6.5" fill="#7c4dff" />
    </g>
  )
}

/** A dark cat looking at the view, in a 100 x 106 box. */
export function SittingCat() {
  return (
    <>
      <path d="M74 98q26 2 22-20-2-10-9-8" fill="none" stroke="#120c2a" strokeWidth="8" strokeLinecap="round" className="a-nod" />
      <path d="M22 102c-4-30 6-44 16-50L32 18l14 10q9-3 18 0l14-10-3 32c12 12 14 32 10 52z" fill="#120c2a" />
      <path d="M42 41h.1M62 41h.1" stroke="#ffd166" strokeWidth="5" strokeLinecap="round" className="a-blink" />
    </>
  )
}

/** Head of the house cat, centred on 0,0 and about 76 wide. */
function CatHead({ headphones = false, asleep = false }: { headphones?: boolean; asleep?: boolean }) {
  return (
    <>
      <path d="M-33-8l-3-27q0-5 5-3l19 11zM33-8l3-27q0-5-5-3l-19 11z" fill={FUR} />
      <path d="M-29-16l-2-14 11 7zM29-16l2-14-11 7z" fill="#ffb3d9" />
      <ellipse rx="38" ry="30" fill={FUR} />
      <g fill="#ff9ccb" fillOpacity=".7">
        <ellipse cx="-22" cy="8" rx="6" ry="3.6" />
        <ellipse cx="22" cy="8" rx="6" ry="3.6" />
      </g>
      <path d={asleep ? 'M-20-1q6 6 12 0M8-1q6 6 12 0' : 'M-20 1q6-8 12 0M8 1q6-8 12 0'} {...stroke} />
      <path d="M-6 8q3 5 6 0 3 5 6 0" {...stroke} strokeWidth="2.5" />
      {headphones && (
        <>
          <path d="M-37-2C-38-44 38-44 37-2" fill="none" stroke="#7c4dff" strokeWidth="5.5" strokeLinecap="round" />
          <rect x="-45" y="-12" width="13" height="25" rx="6.5" fill="#7c4dff" />
          <rect x="32" y="-12" width="13" height="25" rx="6.5" fill="#7c4dff" />
        </>
      )}
    </>
  )
}

/** Friends list: a cat listening to music on a cloud. */
export function MusicCat({ className }: { className?: string }) {
  return (
    <Frame box="0 0 220 130" className={className}>
      <g fill="#2c2563">
        <circle cx="44" cy="108" r="18" />
        <circle cx="176" cy="104" r="22" />
        <rect x="18" y="104" width="184" height="26" rx="13" />
      </g>
      <Sparks places={[[42, 42, 1.1], [184, 36, 1.3], [112, 10, 0.8], [196, 74, 0.7]]} />
      <path d="M172 96q26-2 22-22-3-9-11-5" fill="none" stroke={FUR_SHADE} strokeWidth="11" strokeLinecap="round" />
      <path d="M84 116c0-34 22-50 48-50s46 18 46 50z" fill={FUR} />
      <path d="M130 116c0-14 10-24 24-24s24 10 24 24z" fill={FUR_SHADE} />
      <g transform="translate(94 68)">
        <g className="a-nod">
          <CatHead headphones />
        </g>
      </g>
      <rect x="60" y="102" width="30" height="16" rx="8" fill={FUR} />
      <rect x="98" y="102" width="30" height="16" rx="8" fill={FUR} />
      <path d="M69 108v5M76 108v5M107 108v5M114 108v5" {...stroke} strokeWidth="2" opacity=".35" />
      <At x={160} y={44} className="a-rise">
        <path d="M0 6V-8l9-2v13M0 6a3.5 3 0 1 1-3-3M9 3a3.5 3 0 1 1-3-3" fill="#c4b5fd" stroke="#c4b5fd" strokeWidth="2" strokeLinejoin="round" />
      </At>
    </Frame>
  )
}

/** No friends yet: a cat asleep in a box. */
export function BoxCat({ className }: { className?: string }) {
  return (
    <Frame box="0 0 180 140" className={className}>
      <g stroke="#ffd166" strokeWidth="4" strokeLinecap="round" className="a-pulse">
        <path d="M128 22l6-12M142 32l12-8M146 48l13-1" />
      </g>
      <path d="M36 74h108l-8-14H44z" fill="#3a2a86" />
      <g transform="translate(90 58)">
        <g className="a-float">
          <CatHead asleep />
        </g>
      </g>
      <path d="M36 74h108v50q0 8-8 8H44q-8 0-8-8z" fill="#7c5ce6" />
      <path d="M90 74h54v50q0 8-8 8H90z" fill="#6846d6" />
      <path d="M36 74L12 90l20 14 12-18zM144 74l24 16-20 14-12-18z" fill="#9a7ef2" />
      <rect x="56" y="68" width="22" height="14" rx="7" fill={FUR} />
      <rect x="102" y="68" width="22" height="14" rx="7" fill={FUR} />
      <path d={HEART} transform="translate(90 106) scale(1.8)" fill="#c9b6ff" />
    </Frame>
  )
}

/** Somebody wants to be friends. */
export function LoveLetter({ className }: { className?: string }) {
  return (
    <Frame box="0 0 120 76" className={className}>
      <g stroke="#ffd166" strokeWidth="3.5" strokeLinecap="round">
        <path d="M14 26L6 20M12 40H3M106 26l8-6M108 40h9" />
      </g>
      <g className="a-float">
        <path d="M26 30l34-20 34 20v36q0 5-5 5H31q-5 0-5-5z" fill="#8b6cf0" />
        <rect x="34" y="14" width="52" height="46" rx="5" fill="#fff6fb" />
        <At x={60} y={34} scale={2.6} className="a-pulse">
          <path d={HEART} fill="#ff4d8d" />
        </At>
        <path d="M26 32l34 24 34-24v34q0 5-5 5H31q-5 0-5-5z" fill="#c4b0ff" />
        <path d="M28 69l24-18M92 69L68 51" stroke="#9a7ef2" strokeWidth="3" strokeLinecap="round" />
      </g>
    </Frame>
  )
}

/** A shield that is on your side. */
export function ShieldPal({ className, upset = false }: { className?: string; upset?: boolean }) {
  const main = upset ? '#e11d5b' : '#8b6cf0'
  return (
    <Frame box="0 0 120 120" className={className}>
      {!upset && <Sparks places={[[14, 46, 1.2], [104, 34, 1], [100, 88, 0.8]]} />}
      <g className={upset ? undefined : 'a-float'}>
        <path d="M60 8q20 14 40 14v34q0 36-40 56Q20 92 20 56V22q20 0 40-14z" fill={main} />
        <path d="M60 19q15 10 30 12v25q0 28-30 44z" fill="#fff" fillOpacity=".14" />
        {upset ? (
          <path d="M42 50l12 12m0-12L42 62M66 50l12 12m0-12L66 62M48 82q12-10 24 0" {...stroke} strokeWidth="4" />
        ) : (
          <>
            <g className="a-blink">
              <circle cx="46" cy="54" r="5" fill={LINE} />
              <circle cx="74" cy="54" r="5" fill={LINE} />
            </g>
            <path d="M51 66q9 8 18 0" {...stroke} strokeWidth="3.5" />
            <g fill="#ff9ccb" fillOpacity=".7">
              <ellipse cx="38" cy="64" rx="5" ry="3" />
              <ellipse cx="82" cy="64" rx="5" ry="3" />
            </g>
          </>
        )}
      </g>
    </Frame>
  )
}

/** Two dice beside a conversation idea. */
export function DicePair({ className }: { className?: string }) {
  return (
    <Frame box="0 0 64 64" className={className}>
      <g transform="rotate(-12 24 38)">
        <rect x="6" y="20" width="34" height="34" rx="9" fill="#8b6cf0" />
        <g fill="#fff">
          <circle cx="16" cy="30" r="3.2" />
          <circle cx="30" cy="30" r="3.2" />
          <circle cx="23" cy="37" r="3.2" />
          <circle cx="16" cy="44" r="3.2" />
          <circle cx="30" cy="44" r="3.2" />
        </g>
      </g>
      <g transform="rotate(14 46 20)">
        <rect x="33" y="7" width="26" height="26" rx="7" fill="#c4b0ff" />
        <g fill={LINE}>
          <circle cx="41" cy="15" r="2.6" />
          <circle cx="51" cy="25" r="2.6" />
        </g>
      </g>
    </Frame>
  )
}

/** A chat bubble that has been crowned. */
export function CrownPal({ className }: { className?: string }) {
  return (
    <Frame box="0 0 120 110" className={className}>
      <path d="M36 44h48a12 12 0 0 1 12 12v26a12 12 0 0 1-12 12H58l-16 14 2-14h-8a12 12 0 0 1-12-12V56a12 12 0 0 1 12-12z" fill="#8b6cf0" />
      <circle cx="46" cy="68" r="4.2" fill={LINE} />
      <path d="M69 69q5-6 10 0" fill="none" stroke={LINE} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M53 78q7 7 14 0" fill="none" stroke={LINE} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M34 42 29 14l16 12L60 6l15 20 16-12-5 28z" fill="#ffc94d" />
      <path d="M34 42h52l1.400-8H32.600z" fill="#f0a92c" />
      <circle cx="60" cy="27" r="4" fill="#ff8fab" />
      <path d="M104 22v10M99 27h10M14 60v8M10 64h8" stroke="#ffc94d" strokeWidth="2.600" strokeLinecap="round" />
    </Frame>
  )
}

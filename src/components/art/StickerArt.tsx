import type { ReactNode } from 'react'
import './art.css'
import { INK } from './bodies.ts'
import { At, Character, HEART, SPARK, STAR } from './Character.tsx'
import { useArtPause } from './useArtPause.ts'

const line = { fill: 'none', stroke: INK, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const TEAR = 'M0-4C2.6-.6 3.4 1 3.4 2.4a3.4 3.4 0 0 1-6.8 0C-3.4 1-2.6-.6 0-4z'

/** Deterministic confetti: each piece flies out along its own direction. */
function Confetti({ x, y, reach = 22 }: { x: number; y: number; reach?: number }) {
  const colors = ['#fbbf24', '#22d3ee', '#fb7185', '#818cf8', '#34d399']
  return Array.from({ length: 10 }, (_, i) => {
    const angle = -Math.PI * (0.05 + i * 0.1)
    return (
      <At
        key={i}
        x={x}
        y={y}
        className="a-burst"
        delay={(i % 3) * 0.12}
        style={{
          ['--x' as string]: `${Math.cos(angle) * reach}px`,
          ['--y' as string]: `${Math.sin(angle) * reach}px`,
        }}
      >
        <rect x="-2" y="-1.3" width="4" height="2.6" rx=".6" fill={colors[i % colors.length]} />
      </At>
    )
  })
}

function Zs({ x, y }: { x: number; y: number }) {
  return [0, 0.7, 1.4].map((delay, i) => (
    <At key={delay} x={x + i * 5} y={y - i * 4} scale={0.7 + i * 0.2} className="a-rise" delay={delay}>
      <path d="M-3-3h6l-6 6h6" fill="none" stroke="#a5b4fc" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </At>
  ))
}

function Owl({ asleep = false, children }: { asleep?: boolean; children?: ReactNode }) {
  return (
    <>
      <path d="M14 14l9 4h18l9-4-2 14v14a16 16 0 0 1-32 0V28z" fill="#8b5cf6" />
      <path d="M23 38a9 9 0 0 1 18 0v8a9 9 0 0 1-18 0z" fill="#c4b5fd" />
      <path d="M28 42q2 2.6 4 0 2 2.6 4 0M28 47q2 2.6 4 0 2 2.6 4 0" {...line} stroke="#8b5cf6" strokeWidth="1.8" />
      <path d="M16 32q-5 9 1 17M48 32q5 9-1 17" {...line} stroke="#6d28d9" strokeWidth="4" />
      <circle cx="24" cy="27" r="8" fill="#ede9fe" />
      <circle cx="40" cy="27" r="8" fill="#ede9fe" />
      {asleep ? (
        <path d="M19.5 27q4.5 4.5 9 0M35.5 27q4.5 4.5 9 0" {...line} />
      ) : (
        <g className="a-blink">
          <g className="a-look">
            <circle cx="24" cy="27" r="4.2" fill={INK} />
            <circle cx="40" cy="27" r="4.2" fill={INK} />
            <circle cx="25.5" cy="25.5" r="1.3" fill="#fff" />
            <circle cx="41.5" cy="25.5" r="1.3" fill="#fff" />
          </g>
        </g>
      )}
      <path d="M29 32h6l-3 5z" fill="#fbbf24" />
      <path d="M26 57v3M30 57v3M34 57v3M38 57v3" {...line} stroke="#fbbf24" strokeWidth="2.6" />
      {children}
    </>
  )
}

const ART: Record<string, ReactNode> = {
  // --- Bubble Vibes ------------------------------------------------------------
  hi: (
    <>
      <Character color="#22d3ee" body={0} eyes="dots" mouth="smile" motion="a-float" />
      <At x={53} y={33} scale={1.1}>
        <g className="a-wave">
          <path
            d="M-4 8c-3-3-4-8-3-9s2 0 3 2l-1-9c0-2 3-2 3 0l1 6V-11c0-2 3-2 3 0v9l2-7c.6-2 3-1 2.6 1l-2 9c-.7 4-5.6 6-8.6 2z"
            fill="#a5f3fc"
            stroke={INK}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </g>
      </At>
    </>
  ),
  haha: (
    <Character color="#fbbf24" body={2} eyes="happy" mouth="grin" motion="a-laugh">
      <At x={13} y={27} className="a-fall">
        <path d={TEAR} fill="#38bdf8" />
      </At>
      <At x={51} y={27} className="a-fall" delay={0.5}>
        <path d={TEAR} fill="#38bdf8" />
      </At>
    </Character>
  ),
  love: (
    <>
      <Character color="#fb7185" body={2} eyes="hearts" mouth="smile" motion="a-sway" />
      {[
        [10, 14, 0],
        [56, 16, 0.8],
        [33, 4, 1.5],
      ].map(([x = 0, y = 0, delay = 0]) => (
        <At key={x} x={x} y={y} className="a-rise" delay={delay}>
          <path d={HEART} fill="#f43f5e" />
        </At>
      ))}
    </>
  ),
  cry: (
    <Character color="#60a5fa" body={0} eyes="closed" mouth="wavy" motion="a-shake">
      {[20, 44].map((x, i) =>
        [0, 0.75].map((delay) => (
          <At key={`${x}${delay}`} x={x} y={33} className="a-fall" delay={delay + i * 0.3}>
            <path d={TEAR} fill="#e0f2fe" />
          </At>
        )),
      )}
    </Character>
  ),
  blush: <Character color="#f9a8d4" body={3} eyes="side" mouth="smile" blush motion="a-sway" />,
  cool: (
    <>
      <Character color="#34d399" body={1} eyes="shades" mouth="smile" motion="a-nod" />
      <At x={54} y={12} className="a-twinkle">
        <path d={SPARK} fill="#fff" />
      </At>
    </>
  ),
  hmm: (
    <>
      <Character color="#c084fc" body={1} eyes="side" mouth="flat" motion="a-float" />
      {[0, 1, 2].map((i) => (
        <At key={i} x={40 + i * 7} y={5} className="a-dots" delay={i * 0.2}>
          <circle r="2.4" fill="#e9d5ff" />
        </At>
      ))}
    </>
  ),
  wink: (
    <>
      <Character color="#fb923c" body={3} eyes="wink" mouth="smile" motion="a-nod" />
      <At x={55} y={21} className="a-twinkle" delay={0.3}>
        <path d={STAR} fill="#fde68a" />
      </At>
    </>
  ),

  // --- Night Owl -----------------------------------------------------------------
  'still-up': (
    <g className="a-float">
      <Owl />
    </g>
  ),
  moon: (
    <>
      <g className="a-sway">
        <path d="M40 6a27 27 0 1 0 16 38A23 23 0 0 1 40 6z" fill="#fde68a" />
        <path d="M17 33q3.5 4 7 0M30 37q3.5 4 7 0" {...line} />
        <path d="M23 44q3 2.5 6 1" {...line} strokeWidth="2.4" />
        <circle cx="19" cy="20" r="2.6" fill="#fbbf24" fillOpacity=".6" />
        <circle cx="33" cy="53" r="2" fill="#fbbf24" fillOpacity=".6" />
      </g>
      <Zs x={44} y={22} />
    </>
  ),
  coffee: (
    <>
      {[22, 31, 40].map((x, i) => (
        <At key={x} x={x} y={14} className="a-rise" delay={i * 0.6}>
          <path d="M0 6q-4-3 0-6t0-6" fill="none" stroke="#cbd5e1" strokeWidth="2.6" strokeLinecap="round" />
        </At>
      ))}
      <path d="M46 30h5a8 8 0 0 1 0 16h-6" fill="none" stroke="#f8fafc" strokeWidth="4" />
      <path d="M13 25h36v19a13 13 0 0 1-13 13H26a13 13 0 0 1-13-13z" fill="#f8fafc" />
      <ellipse cx="31" cy="25" rx="18" ry="4" fill="#92400e" />
      <g className="a-blink">
        <circle cx="25" cy="39" r="3" fill={INK} />
        <circle cx="37" cy="39" r="3" fill={INK} />
      </g>
      <path d="M28 45q3 3 6 0" {...line} strokeWidth="2.4" />
    </>
  ),
  'shooting-star': (
    <>
      {[
        [12, 14, 0],
        [50, 46, 0.6],
        [16, 50, 1.2],
      ].map(([x = 0, y = 0, delay = 0]) => (
        <At key={x} x={x} y={y} scale={0.7} className="a-twinkle" delay={delay}>
          <path d={SPARK} fill="#c7d2fe" />
        </At>
      ))}
      <g className="a-streak">
        <path d="M34 28L60 10M38 34l20-10M30 23L48 8" stroke="#fde68a" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" />
        <g transform="translate(28 34) scale(2.5)">
          <path d={STAR} fill="#fbbf24" stroke="#fbbf24" strokeWidth="1.5" strokeLinejoin="round" />
        </g>
        <circle cx="24" cy="33" r="2" fill={INK} />
        <circle cx="32" cy="33" r="2" fill={INK} />
        <path d="M26 37.5q2 1.8 4 0" {...line} strokeWidth="1.8" />
      </g>
    </>
  ),
  headphones: (
    <>
      <g className="a-nod">
        <Owl>
          <path d="M13 30C10 2 54 2 51 30" fill="none" stroke="#22d3ee" strokeWidth="4" strokeLinecap="round" />
          <rect x="8" y="23" width="9" height="14" rx="4" fill="#0891b2" />
          <rect x="47" y="23" width="9" height="14" rx="4" fill="#0891b2" />
        </Owl>
      </g>
      {[
        [6, 14, 0],
        [58, 12, 1],
      ].map(([x = 0, y = 0, delay = 0]) => (
        <At key={x} x={x} y={y} className="a-rise" delay={delay}>
          <path d="M-1 3V-5l5-1.5V1.5" fill="none" stroke="#67e8f9" strokeWidth="1.8" />
          <circle cx="-2.7" cy="3" r="2" fill="#67e8f9" />
          <circle cx="2.3" cy="1.5" r="2" fill="#67e8f9" />
        </At>
      ))}
    </>
  ),
  dozing: (
    <>
      <g className="a-slump">
        <Owl asleep />
      </g>
      <Zs x={48} y={14} />
    </>
  ),
  ramen: (
    <>
      {[24, 34, 44].map((x, i) => (
        <At key={x} x={x} y={12} className="a-rise" delay={i * 0.5}>
          <path d="M0 5q-3.5-2.5 0-5t0-5" fill="none" stroke="#cbd5e1" strokeWidth="2.4" strokeLinecap="round" />
        </At>
      ))}
      <g className="a-sway">
        <path d="M44 32L58 8M39 32L52 6" stroke="#d97706" strokeWidth="2.6" strokeLinecap="round" />
      </g>
      <path d="M12 32q4-7 8 0t8 0 8 0 8 0 8 0v5H12z" fill="#fde68a" />
      <circle cx="22" cy="30" r="5" fill="#fff" />
      <circle cx="22" cy="30" r="2.5" fill="#fbbf24" />
      <path d="M6 33h52a26 22 0 0 1-17 22v3H23v-3A26 22 0 0 1 6 33z" fill="#ef4444" />
      <path d="M8 38h48" stroke="#fff" strokeOpacity=".5" strokeWidth="2" />
      <g className="a-blink">
        <circle cx="26" cy="45" r="2.6" fill={INK} />
        <circle cx="38" cy="45" r="2.6" fill={INK} />
      </g>
      <path d="M29.5 49q2.5 2.4 5 0" {...line} strokeWidth="2" />
    </>
  ),

  // --- Hype & Chaos -----------------------------------------------------------------
  fire: (
    <>
      <g className="a-flicker">
        <path d="M33 3c3 10 18 17 18 35a19 19 0 0 1-38 0c0-9 5-13 7-20 3 3 4 5 5 8 5-6 8-13 8-23z" fill="#f97316" />
        <path d="M33 26c2 6 9 9 9 18a10 10 0 0 1-20 0c0-6 3-8 4-12 2 1.5 2.5 3 3 4 2.5-3 4-6 4-10z" fill="#fde047" />
      </g>
      <g className="a-blink">
        <circle cx="26" cy="44" r="3" fill={INK} />
        <circle cx="38" cy="44" r="3" fill={INK} />
      </g>
      <path d="M27 50h10a5 5 0 0 1-10 0z" fill={INK} />
    </>
  ),
  rocket: (
    <>
      {[10, 54, 46].map((x, i) => (
        <At key={x} x={x} y={14 + i * 12} className="a-fall" delay={i * 0.35}>
          <path d="M0-5V5" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
        </At>
      ))}
      <g className="a-shake">
        <g className="a-flicker">
          <path d="M25 47q7 18 14 0z" fill="#f97316" />
          <path d="M28 47q4 10 8 0z" fill="#fde047" />
        </g>
        <path d="M21 33l-8 10v7l9-4zM43 33l8 10v7l-9-4z" fill="#f43f5e" />
        <path d="M32 2c8 7 11 16 11 26 0 8-2 14-4 19H25c-2-5-4-11-4-19C21 18 24 9 32 2z" fill="#e2e8f0" />
        <path d="M32 2c4 3.5 6.8 7.6 8.6 12H23.4C25.2 9.6 28 5.5 32 2z" fill="#f43f5e" />
        <circle cx="32" cy="26" r="7.5" fill="#0ea5e9" stroke="#64748b" strokeWidth="2" />
        <circle cx="29.5" cy="26" r="1.7" fill={INK} />
        <circle cx="34.5" cy="26" r="1.7" fill={INK} />
      </g>
    </>
  ),
  party: (
    <>
      <Confetti x={34} y={30} reach={30} />
      <g className="a-shake">
        <path d="M8 58l14-34 20 20z" fill="#818cf8" />
        <path d="M15 41l10 10M19 31l16 16" stroke="#c7d2fe" strokeWidth="3" />
        <ellipse cx="32" cy="34" rx="14" ry="5" transform="rotate(45 32 34)" fill="#4338ca" />
      </g>
      <path d="M38 22c4-4 2-8 6-11M44 28c5-1 7 2 13-1" fill="none" stroke="#fb7185" strokeWidth="2.6" strokeLinecap="round" />
    </>
  ),
  bomb: (
    <>
      <g className="a-shake">
        <path d="M40 16q4-9 12-7" fill="none" stroke="#a16207" strokeWidth="3" strokeLinecap="round" />
        <rect x="34" y="13" width="11" height="8" rx="2" transform="rotate(28 39 17)" fill="#475569" />
        <circle cx="29" cy="38" r="21" fill="#334155" />
        <path d="M15 31a16 16 0 0 1 9-9" fill="none" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
        <circle cx="22" cy="37" r="5.5" fill="#fff" />
        <circle cx="37" cy="37" r="5.5" fill="#fff" />
        <circle cx="23" cy="38" r="2.2" fill={INK} />
        <circle cx="36" cy="38" r="2.2" fill={INK} />
        <path d="M23 49q2.5-3 5 0t5 0 5 0" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      </g>
      <At x={54} y={9} scale={1.3} className="a-twinkle" style={{ animationDuration: '0.4s' }}>
        <path d={SPARK} fill="#fde047" />
      </At>
    </>
  ),
  bolt: (
    <>
      {[
        [9, 22, 0],
        [56, 16, 0.5],
        [54, 48, 1],
      ].map(([x = 0, y = 0, delay = 0]) => (
        <At key={y} x={x} y={y} scale={0.8} className="a-twinkle" delay={delay}>
          <path d={SPARK} fill="#fef08a" />
        </At>
      ))}
      <g className="a-bounce">
        <path d="M36 3L12 36h15l-5 25 27-36H33z" fill="#facc15" stroke="#facc15" strokeWidth="3" strokeLinejoin="round" />
        <circle cx="27" cy="29" r="2.8" fill={INK} />
        <circle cx="36" cy="29" r="2.8" fill={INK} />
        <path d="M28 34.5h7a3.5 3.5 0 0 1-7 0z" fill={INK} />
      </g>
    </>
  ),
  skull: (
    <g className="a-laugh">
      <path d="M32 5c14 0 24 9 24 22 0 8-4 13-9 16v6H17v-6c-5-3-9-8-9-16C8 14 18 5 32 5z" fill="#f1f5f9" />
      <ellipse cx="22" cy="28" rx="6" ry="7" fill={INK} />
      <ellipse cx="42" cy="28" rx="6" ry="7" fill={INK} />
      <path d="M32 35l-3 5h6z" fill={INK} />
      <g className="a-bounce" style={{ animationDuration: '0.42s' }}>
        <path d="M19 51h26v3a6 6 0 0 1-6 6H25a6 6 0 0 1-6-6z" fill="#cbd5e1" />
      </g>
      <path d="M25 44v5M32 44v5M39 44v5M26 51v5M32 51v6M38 51v5" stroke={INK} strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  trophy: (
    <>
      <Confetti x={32} y={18} reach={28} />
      <g className="a-bounce" style={{ animationDuration: '1.2s' }}>
        <path d="M17 14H8c0 10 3 16 12 18M47 14h9c0 10-3 16-12 18" fill="none" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" />
        <path d="M15 8h34v12c0 12-6 20-17 20S15 32 15 20z" fill="#fbbf24" />
        <path d="M29 39h6v9h-6zM21 48h22v8H21z" fill="#f59e0b" />
        <circle cx="26" cy="19" r="3" fill={INK} />
        <circle cx="38" cy="19" r="3" fill={INK} />
        <path d="M27 26h10a5 5 0 0 1-10 0z" fill={INK} />
      </g>
    </>
  ),
}

/** An unknown id, from a newer version or a tampered client, shows its description instead. */
export function StickerArt({ stickerId, alt, className = '' }: { stickerId: string; alt: string; className?: string }) {
  const ref = useArtPause()
  if (!Object.hasOwn(ART, stickerId)) {
    return <span className="text-sm text-ink-muted italic">Sticker: {alt}</span>
  }
  return (
    <svg ref={ref} viewBox="-4 -4 72 72" role="img" aria-label={alt} className={`art ${className}`}>
      {ART[stickerId]}
    </svg>
  )
}

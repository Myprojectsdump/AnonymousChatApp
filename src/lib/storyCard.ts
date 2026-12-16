/**
 * Draws a few messages as a tall picture for stories, entirely on this device.
 *
 * The picture never says who was talking. Both people have the same two made-up faces in every
 * card, names and usernames are covered up inside the text, and times and safety codes are not
 * even passed in here.
 */
import { BUBBLE_BODIES, INK } from '../components/art/bodies.ts'
import { APP_NAME, DEFAULT_SITE_URL } from './brand.ts'

export const STORY_WIDTH = 1080
export const STORY_HEIGHT = 1920
export const MAX_STORY_MESSAGES = 4

export type StoryContent =
  | { type: 'text'; text: string }
  /** A sticker or a reaction, already drawn. */
  | { type: 'art'; image: CanvasImageSource; width: number; height: number }
  | {
      type: 'card'
      question: string
      options: readonly { text: string; chips: readonly string[]; tone: 'plain' | 'picked' | 'right' | 'lie' }[]
      result: string
    }

export type StoryItem = { mine: boolean; content: StoryContent }

// -----------------------------------------------------------------------------
// What may be read on the picture
// -----------------------------------------------------------------------------

const COVER = '•••'

/** Covers @handles and the given names. Only whole words, so "Al" does not change "Also". */
export function coverNames(text: string, names: readonly string[]): string {
  const covered = text.replace(/(^|[^\p{L}\p{N}_])@[\p{L}\p{N}_.]{2,}/gu, `$1${COVER}`)
  const words = names
    .map((name) => name.trim())
    .filter((name) => name.length > 1)
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'))
  if (words.length === 0) return covered
  return covered.replace(new RegExp(`(?<![\\p{L}\\p{N}_])(?:${words.join('|')})(?![\\p{L}\\p{N}_])`, 'giu'), COVER)
}

/** The address people can visit. While testing on this computer, that is the official one. */
export function publicHost(): string {
  const { hostname, host } = window.location
  const isLocal = /^(localhost|.*\.(localhost|local|test)|[\d.]+|\[.*\])$/.test(hostname)
  return isLocal ? new URL(import.meta.env.VITE_SITE_URL || DEFAULT_SITE_URL).host : host
}

// -----------------------------------------------------------------------------
// Text
// -----------------------------------------------------------------------------

const BODY = '"Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif'
const DISPLAY = `"Gabarito Variable", ${BODY}`
const RIGHT_TO_LEFT = /[֐-ࣿיִ-﷿ﹰ-ﻼ]/
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/** Breaks between words, and inside a word only when it is wider than the line itself. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const fits = (line: string) => ctx.measureText(line).width <= width
  const lines: string[] = []
  for (const paragraph of text.trim().split(/\n+/)) {
    let line = ''
    for (const word of paragraph.trim().split(/\s+/)) {
      const longer = line ? `${line} ${word}` : word
      if (fits(longer)) {
        line = longer
        continue
      }
      if (line) lines.push(line)
      line = ''
      if (fits(word)) {
        line = word
        continue
      }
      for (const { segment } of graphemes.segment(word)) {
        if (line && !fits(line + segment)) {
          lines.push(line)
          line = ''
        }
        line += segment
      }
    }
    lines.push(line)
  }
  return lines
}

function shorten(ctx: CanvasRenderingContext2D, lines: readonly string[], most: number, width: number): string[] {
  if (lines.length <= most) return [...lines]
  const kept = lines.slice(0, most)
  let last = Array.from(graphemes.segment(kept[most - 1] ?? ''), ({ segment }) => segment)
  while (last.length > 1 && ctx.measureText(`${last.join('').trimEnd()}…`).width > width) last = last.slice(0, -1)
  kept[most - 1] = `${last.join('').trimEnd()}…`
  return kept
}

// -----------------------------------------------------------------------------
// Layout
// -----------------------------------------------------------------------------

/** Stories put their own buttons over the top and the bottom, so both stay free of messages. */
const TOP = 420
const BOTTOM = 1550
const SIDE = 76
const FACE = 92
const COLUMN = STORY_WIDTH - 2 * SIDE - FACE - 24

const COLORS = {
  canvas: '#0b0f17',
  surface: '#131926',
  ink: '#f3f0ff',
  muted: '#b6b0d6',
  mine: '#4f3fa0',
  theirs: '#1e2638',
  line: '#33405c',
  cyan: '#4cd7f0',
  amber: '#ffc94d',
  option: '#232c41',
  picked: '#5b49b5',
  right: '#0b6b50',
  lie: '#c8174a',
} as const

type Block = { height: number; draw: (x: number, y: number) => void; width: number }

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function drawLines(
  ctx: CanvasRenderingContext2D,
  lines: readonly string[],
  box: { x: number; y: number; width: number; lineHeight: number },
) {
  ctx.textBaseline = 'middle'
  const rtl = RIGHT_TO_LEFT.test(lines.join(''))
  ctx.direction = rtl ? 'rtl' : 'ltr'
  ctx.textAlign = rtl ? 'right' : 'left'
  lines.forEach((line, index) => {
    ctx.fillText(line, rtl ? box.x + box.width : box.x, box.y + (index + 0.5) * box.lineHeight)
  })
  ctx.direction = 'ltr'
  ctx.textAlign = 'left'
}

function textBlock(ctx: CanvasRenderingContext2D, text: string, mine: boolean, scale: number, most: number): Block {
  const size = 46 * scale
  const lineHeight = size * 1.34
  const padX = 34 * scale + 6
  const padY = 24 * scale + 4
  const font = `400 ${size}px ${BODY}`
  ctx.font = font
  const room = COLUMN - 2 * padX
  const lines = shorten(ctx, wrap(ctx, text, room), most, room)
  const inner = Math.min(room, Math.ceil(Math.max(...lines.map((line) => ctx.measureText(line).width))))
  const width = inner + 2 * padX
  const height = lines.length * lineHeight + 2 * padY
  return {
    width,
    height,
    draw(x, y) {
      const r = 40
      round(ctx, x, y, width, height, mine ? [r, 10, r, r] : [10, r, r, r])
      ctx.fillStyle = mine ? COLORS.mine : COLORS.theirs
      ctx.fill()
      ctx.font = font
      ctx.fillStyle = COLORS.ink
      drawLines(ctx, lines, { x: x + padX, y: y + padY, width: inner, lineHeight })
    },
  }
}

function artBlock(ctx: CanvasRenderingContext2D, content: Extract<StoryContent, { type: 'art' }>, scale: number): Block {
  const width = content.width * scale
  const height = content.height * scale
  return { width, height, draw: (x, y) => ctx.drawImage(content.image, x, y, width, height) }
}

const TONES = { plain: COLORS.option, picked: COLORS.picked, right: COLORS.right, lie: COLORS.lie } as const

function cardBlock(
  ctx: CanvasRenderingContext2D,
  content: Extract<StoryContent, { type: 'card' }>,
  scale: number,
  most: number,
): Block {
  const width = COLUMN
  const pad = 36 * scale
  const inner = width - 2 * pad
  const size = 40 * scale
  const lineHeight = size * 1.28
  const gap = 14 * scale
  const fonts = {
    question: `600 ${44 * scale}px ${DISPLAY}`,
    option: `400 ${size}px ${BODY}`,
    chip: `600 ${27 * scale}px ${BODY}`,
    result: `600 ${38 * scale}px ${BODY}`,
  }
  ctx.font = fonts.question
  const question = shorten(ctx, wrap(ctx, content.question, inner), most, inner)
  const questionLine = 44 * scale * 1.22
  ctx.font = fonts.chip
  const chipPad = 18 * scale
  const options = content.options.map((option) => {
    ctx.font = fonts.chip
    const chips = option.chips.map((label) => ({ label, width: ctx.measureText(label).width + 2 * chipPad }))
    const chipRoom = chips.reduce((sum, chip) => sum + chip.width + 8 * scale, 0)
    const room = inner - 2 * 28 * scale - chipRoom - (chips.length > 0 ? 12 * scale : 0)
    ctx.font = fonts.option
    const lines = shorten(ctx, wrap(ctx, option.text, room), most, room)
    return { ...option, chips, chipRoom, room, lines, height: lines.length * lineHeight + 2 * 20 * scale }
  })
  ctx.font = fonts.result
  const result = shorten(ctx, wrap(ctx, content.result, inner), 2, inner)
  const resultLine = 38 * scale * 1.3
  const height =
    pad * 2 +
    question.length * questionLine +
    options.reduce((sum, option) => sum + option.height + gap, 8 * scale) +
    16 * scale +
    result.length * resultLine
  return {
    width,
    height,
    draw(x, y) {
      round(ctx, x, y, width, height, 40)
      ctx.fillStyle = COLORS.surface
      ctx.fill()
      ctx.lineWidth = 3
      ctx.strokeStyle = 'rgb(255 201 77 / 0.4)'
      ctx.stroke()
      let top = y + pad
      ctx.font = fonts.question
      ctx.fillStyle = COLORS.amber
      drawLines(ctx, question, { x: x + pad, y: top, width: inner, lineHeight: questionLine })
      top += question.length * questionLine + 8 * scale
      for (const option of options) {
        top += gap
        round(ctx, x + pad, top, inner, option.height, 24)
        ctx.fillStyle = TONES[option.tone]
        ctx.fill()
        ctx.font = fonts.option
        ctx.fillStyle = COLORS.ink
        const text = { x: x + pad + 28 * scale, y: top + 20 * scale, width: option.room, lineHeight }
        drawLines(ctx, option.lines, text)
        let right = x + pad + inner - 18 * scale - option.chipRoom
        for (const chip of option.chips) {
          const chipHeight = 44 * scale
          round(ctx, right + 8 * scale, top + (option.height - chipHeight) / 2, chip.width, chipHeight, chipHeight / 2)
          ctx.fillStyle = 'rgb(255 255 255 / 0.22)'
          ctx.fill()
          ctx.font = fonts.chip
          ctx.fillStyle = '#ffffff'
          ctx.textBaseline = 'middle'
          ctx.fillText(chip.label, right + 8 * scale + chipPad, top + option.height / 2)
          right += chip.width + 8 * scale
        }
        top += option.height
      }
      ctx.font = fonts.result
      ctx.fillStyle = COLORS.amber
      drawLines(ctx, result, { x: x + pad, y: top + 16 * scale, width: inner, lineHeight: resultLine })
    },
  }
}

// -----------------------------------------------------------------------------
// Decoration
// -----------------------------------------------------------------------------

/** The bubble people of the app. These two stand for everybody, so they give nobody away. */
function drawFace(ctx: CanvasRenderingContext2D, mine: boolean, x: number, y: number, size: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 64, size / 64)
  if (mine) {
    ctx.translate(64, 0)
    ctx.scale(-1, 1)
  }
  ctx.fillStyle = mine ? '#9b7bff' : '#22d3ee'
  ctx.fill(new Path2D(BUBBLE_BODIES[mine ? 0 : 2]))
  ctx.fillStyle = INK
  ctx.strokeStyle = INK
  ctx.lineWidth = 3.2
  ctx.lineCap = 'round'
  ctx.fill(new Path2D('M18.8 26a4.2 4.2 0 1 0 8.4 0a4.2 4.2 0 1 0-8.4 0z'))
  if (mine) ctx.stroke(new Path2D('M36.5 27q4.5-5.5 9 0'))
  else ctx.fill(new Path2D('M36.8 26a4.2 4.2 0 1 0 8.4 0a4.2 4.2 0 1 0-8.4 0z'))
  ctx.stroke(new Path2D('M27 36q5 5 10 0'))
  ctx.restore()
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, strength: number) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
  light.addColorStop(0, `rgb(${color} / ${strength})`)
  light.addColorStop(1, `rgb(${color} / 0)`)
  ctx.fillStyle = light
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT)
}

function drawFrame(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = COLORS.canvas
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT)
  glow(ctx, 160, 200, 900, '99 82 246', 0.34)
  glow(ctx, 980, 1760, 860, '34 190 222', 0.2)

  // The sign of the app, with its two characters next to each other.
  drawFace(ctx, false, STORY_WIDTH / 2 - 108, 196, 112)
  drawFace(ctx, true, STORY_WIDTH / 2 + 2, 214, 94)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = COLORS.ink
  ctx.font = `700 60px ${DISPLAY}`
  ctx.fillText(APP_NAME, STORY_WIDTH / 2, 358)

  const badge = `Encrypted 1-on-1 Stranger Chat • ${publicHost()}`
  let size = 34
  do {
    size -= 1
    ctx.font = `600 ${size}px ${BODY}`
  } while (size > 18 && ctx.measureText(badge).width > STORY_WIDTH - 2 * SIDE - 80)
  const width = ctx.measureText(badge).width + 80
  round(ctx, (STORY_WIDTH - width) / 2, 1620, width, 76, 38)
  ctx.fillStyle = COLORS.surface
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = COLORS.line
  ctx.stroke()
  ctx.fillStyle = COLORS.cyan
  ctx.fillText(badge, STORY_WIDTH / 2, 1659)
  ctx.textAlign = 'left'
}

// -----------------------------------------------------------------------------
// The card
// -----------------------------------------------------------------------------

type Placed = { item: StoryItem; block: Block; startsTurn: boolean; gap: number }

const LABEL = 50

function arrange(ctx: CanvasRenderingContext2D, items: readonly StoryItem[], scale: number, most: number) {
  const placed = items.map((item, index): Placed => {
    const { mine, content } = item
    const startsTurn = items[index - 1]?.mine !== mine
    const block =
      content.type === 'text'
        ? textBlock(ctx, content.text, mine, scale, most)
        : content.type === 'art'
          ? artBlock(ctx, content, scale)
          : cardBlock(ctx, content, scale, most)
    return { item, block, startsTurn, gap: index === 0 ? 0 : startsTurn ? 44 : 14 }
  })
  const height = placed.reduce((sum, { block, startsTurn, gap }) => sum + gap + block.height + (startsTurn ? LABEL : 0), 0)
  return { placed, height }
}

/** As large as possible. Only when even small type is too long are the ends of messages cut. */
function arrangeToFit(ctx: CanvasRenderingContext2D, items: readonly StoryItem[]) {
  const room = BOTTOM - TOP
  for (let scale = 1; scale >= 0.6; scale -= 0.05) {
    const result = arrange(ctx, items, scale, Number.POSITIVE_INFINITY)
    if (result.height <= room) return result
  }
  for (let most = 30; most > 1; most--) {
    const result = arrange(ctx, items, 0.6, most)
    if (result.height <= room) return result
  }
  return arrange(ctx, items, 0.6, 1)
}

export async function renderStoryCard(items: readonly StoryItem[]): Promise<Blob> {
  // A canvas does not wait for fonts. If this one cannot be loaded, the system's is used.
  await Promise.allSettled([document.fonts.load(`700 60px ${DISPLAY}`), document.fonts.load(`600 44px ${DISPLAY}`)])
  const canvas = document.createElement('canvas')
  canvas.width = STORY_WIDTH
  canvas.height = STORY_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser cannot draw the picture.')
  drawFrame(ctx)

  const { placed, height } = arrangeToFit(ctx, items)
  let y = TOP + Math.max(0, (BOTTOM - TOP - height) / 2)
  for (const { item, block, startsTurn, gap } of placed) {
    y += gap
    const textSide = SIDE + FACE + 24
    if (startsTurn) {
      drawFace(ctx, item.mine, item.mine ? STORY_WIDTH - SIDE - FACE : SIDE, y, FACE)
      ctx.font = `600 32px ${BODY}`
      ctx.fillStyle = COLORS.muted
      ctx.textBaseline = 'middle'
      ctx.textAlign = item.mine ? 'right' : 'left'
      ctx.fillText(item.mine ? 'You' : 'Stranger', item.mine ? STORY_WIDTH - textSide : textSide, y + 20)
      ctx.textAlign = 'left'
      y += LABEL
    }
    block.draw(item.mine ? STORY_WIDTH - textSide - block.width : textSide, y)
    y += block.height
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be saved.'))), 'image/png')
  })
}

// -----------------------------------------------------------------------------
// Stickers and reactions
// -----------------------------------------------------------------------------

/**
 * Takes a still of artwork that is on the page. Its animations are stopped at a lively moment,
 * and their effect is written into the copy, which has no access to this page's styles.
 */
export async function stillOf(svg: SVGSVGElement, width: number): Promise<Extract<StoryContent, { type: 'art' }>> {
  const { width: boxWidth, height: boxHeight } = svg.viewBox.baseVal
  const height = Math.round((width * boxHeight) / boxWidth)
  for (const animation of svg.getAnimations({ subtree: true })) {
    const { duration, delay = 0 } = animation.effect?.getComputedTiming() ?? {}
    animation.pause()
    if (typeof duration === 'number') animation.currentTime = delay + duration * 0.46
  }
  const copy = svg.cloneNode(true) as SVGSVGElement
  const originals = svg.querySelectorAll<SVGElement>('*')
  copy.querySelectorAll<SVGElement>('*').forEach((element, index) => {
    const original = originals[index]
    if (!original || !/(^|\s)a-/.test(original.getAttribute('class') ?? '')) return
    const { transform, transformOrigin, opacity } = getComputedStyle(original)
    element.setAttribute('style', `transform-box:fill-box;transform-origin:${transformOrigin};transform:${transform};opacity:${opacity}`)
  })
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  copy.setAttribute('width', String(width * 2))
  copy.setAttribute('height', String(height * 2))
  copy.setAttribute('overflow', 'visible')
  const source = new XMLSerializer().serializeToString(copy).replaceAll('var(--font-display)', "'Segoe UI', system-ui, sans-serif")
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`
  await image.decode()
  return { type: 'art', image, width, height }
}

/**
 * Translation of one incoming message, on request only.
 *
 * The browser's own translator keeps the text on this device. Where it is missing, the text
 * has to leave the end-to-end encryption and go to a public service, so that path runs only
 * after the user has agreed to it once.
 */
import { STORAGE_NAMESPACE } from './brand.ts'

const CONSENT_KEY = `${STORAGE_NAMESPACE}:online-translation`
const ENDPOINT = 'https://api.mymemory.translated.net/get'
/** The service's limit for one request is 500 UTF-8 bytes. */
const MAX_CHUNK_BYTES = 480
const TIMEOUT_MS = 12_000

/** Thrown when there is nothing to translate. */
export class SameLanguageError extends Error {
  override readonly name = 'SameLanguageError'
}

// Chrome's built-in translation APIs, which TypeScript's DOM library does not describe yet.
type Availability = 'unavailable' | 'downloadable' | 'downloading' | 'available'
type LanguagePair = { sourceLanguage: string; targetLanguage: string }
type TranslatorApi = {
  availability(pair: LanguagePair): Promise<Availability>
  create(pair: LanguagePair): Promise<{
    translate(text: string): Promise<string>
    destroy?: () => void
  }>
}
type LanguageDetectorApi = {
  availability(): Promise<Availability>
  create(): Promise<{
    detect(text: string): Promise<{ detectedLanguage?: string }[]>
    destroy?: () => void
  }>
}

function baseLanguage(tag: string): string {
  return tag.split('-')[0]?.toLowerCase() ?? tag
}

/** Chinese needs its script or region. For other languages the base tag is enough. */
function targetLanguage(): string {
  const tag = navigator.language || 'en'
  if (baseLanguage(tag) !== 'zh') return baseLanguage(tag)
  return /hant|tw|hk/i.test(tag) ? 'zh-TW' : 'zh-CN'
}

export function targetLanguageName(): string {
  const tag = targetLanguage()
  return new Intl.DisplayNames(undefined, { type: 'language' }).of(tag) ?? tag
}

/** Null when this browser cannot translate the message by itself. */
export async function translateOnDevice(text: string): Promise<string | null> {
  if (!('Translator' in self) || !('LanguageDetector' in self)) return null
  const Translator = self.Translator as TranslatorApi
  const LanguageDetector = self.LanguageDetector as LanguageDetectorApi
  const target = targetLanguage()
  try {
    if ((await LanguageDetector.availability()) === 'unavailable') return null
    const detector = await LanguageDetector.create()
    const [best] = await detector.detect(text)
    detector.destroy?.()
    const source = best?.detectedLanguage
    if (!source || source === 'und') return null
    if (baseLanguage(source) === baseLanguage(target)) throw new SameLanguageError()

    const pair = { sourceLanguage: source, targetLanguage: target }
    if ((await Translator.availability(pair)) === 'unavailable') return null
    const translator = await Translator.create(pair)
    const translated = await translator.translate(text)
    translator.destroy?.()
    return translated
  } catch (error) {
    if (error instanceof SameLanguageError) throw error
    return null // For example, the language pack could not be downloaded.
  }
}

export function hasOnlineConsent(): boolean {
  return localStorage.getItem(CONSENT_KEY) === 'yes'
}

export function giveOnlineConsent(): void {
  localStorage.setItem(CONSENT_KEY, 'yes')
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length
}

/** Breaks after sentences where possible, otherwise between words, otherwise inside one. */
function splitIntoChunks(text: string): string[] {
  const chunks: string[] = []
  let current = ''
  const add = (piece: string) => {
    if (current && byteLength(current + piece) > MAX_CHUNK_BYTES) {
      chunks.push(current)
      current = ''
    }
    current += piece
  }
  for (const sentence of text.split(/(?<=[.!?。！？\n])/)) {
    if (byteLength(sentence) <= MAX_CHUNK_BYTES) {
      add(sentence)
      continue
    }
    for (const word of sentence.split(/(?<=\s)/)) {
      if (byteLength(word) <= MAX_CHUNK_BYTES) add(word)
      else for (const character of word) add(character)
    }
  }
  if (current) chunks.push(current)
  return chunks
}

/** The service returns HTML entities. The parsed document is inert and only its text is used. */
function decodeEntities(value: string): string {
  return new DOMParser().parseFromString(value, 'text/html').body.textContent ?? value
}

type ServiceReply = {
  responseStatus?: number | string
  responseDetails?: string
  quotaFinished?: boolean | null
  responseData?: { translatedText?: unknown }
} | null

async function translateChunk(chunk: string, target: string): Promise<string> {
  if (!chunk.trim()) return chunk
  let response: Response
  try {
    const query = new URLSearchParams({ q: chunk.trim(), langpair: `autodetect|${target}` })
    response = await fetch(`${ENDPOINT}?${query}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
    })
  } catch {
    throw new Error('The translation service could not be reached.')
  }
  const reply = (await response.json().catch(() => null)) as ServiceReply
  if (response.status === 429 || reply?.quotaFinished) {
    throw new Error('The free translation limit for today is used up.')
  }
  // This is how the service says that the text is already in the target language.
  if (/DISTINCT LANGUAGES/i.test(String(reply?.responseDetails))) throw new SameLanguageError()
  const translated = reply?.responseData?.translatedText
  if (Number(reply?.responseStatus) !== 200 || typeof translated !== 'string' || !translated) {
    throw new Error('This message could not be translated.')
  }
  return decodeEntities(translated)
}

/** Sends the text to MyMemory. Call only after giveOnlineConsent(). */
export async function translateOnline(text: string): Promise<string> {
  const target = targetLanguage()
  const chunks = splitIntoChunks(text)
  const parts = await Promise.all(
    chunks.map((chunk) =>
      translateChunk(chunk, target).catch((error: unknown) => {
        // One part of a long, mixed message can already be in the right language.
        if (error instanceof SameLanguageError && chunks.length > 1) return chunk.trim()
        throw error
      }),
    ),
  )
  const translated = parts.join(' ').trim()
  if (translated.toLowerCase() === text.trim().toLowerCase()) throw new SameLanguageError()
  return translated
}

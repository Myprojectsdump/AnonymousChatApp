/** Small on/off choices that stay on this device, and the feedback they control. */
import { STORAGE_NAMESPACE } from './brand.ts'
import { Store } from './store.ts'

const PREFERENCES_KEY = `${STORAGE_NAMESPACE}:preferences`

export type Preferences = {
  haptics: boolean
  sounds: boolean
  /** Whether the friends sidebar is open on wide screens. */
  sidebar: boolean
  /** Which folding parts of the filters are open. */
  showInterests: boolean
  showRegion: boolean
}

const DEFAULTS: Preferences = {
  haptics: true,
  sounds: true,
  sidebar: true,
  showInterests: true,
  showRegion: false,
}

function load(): Preferences {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? 'null')
    if (typeof stored !== 'object' || stored === null) return DEFAULTS
    const read = (key: keyof Preferences) => {
      const value: unknown = Reflect.get(stored, key)
      return typeof value === 'boolean' ? value : DEFAULTS[key]
    }
    return {
      haptics: read('haptics'),
      sounds: read('sounds'),
      sidebar: read('sidebar'),
      showInterests: read('showInterests'),
      showRegion: read('showRegion'),
    }
  } catch {
    return DEFAULTS
  }
}

class PreferencesStore extends Store<Preferences> {
  constructor() {
    super(load())
  }

  set(patch: Partial<Preferences>): void {
    this.setState({ ...this.getSnapshot(), ...patch })
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(this.getSnapshot()))
  }
}

export const preferences = new PreferencesStore()

/** iPhones do not support vibration from web pages, so nothing happens there. */
export function vibrate(milliseconds: number): void {
  if (preferences.getSnapshot().haptics) navigator.vibrate?.(milliseconds)
}

/** Two short notes each, as [frequency in Hz, start in seconds]. */
const CUES = {
  message: [[660, 0], [880, 0.07]],
  /** For the chat that is open: the same two notes, only softer. */
  here: [[660, 0], [880, 0.07]],
  match: [[523, 0], [784, 0.11]],
  friend: [[587, 0], [988, 0.12]],
} as const

const LOUDNESS = { message: 0.16, here: 0.09, match: 0.14, friend: 0.14 } as const

/** Several messages at once make one sound. */
const CUE_GAP_MS = 350

let audio: AudioContext | null = null
let lastCueAt = 0

export function playCue(cue: keyof typeof CUES): void {
  // Browsers refuse sound until the page has been clicked or tapped once.
  if (!preferences.getSnapshot().sounds || !navigator.userActivation?.hasBeenActive) return
  if (performance.now() - lastCueAt < CUE_GAP_MS) return
  lastCueAt = performance.now()
  try {
    audio ??= new AudioContext()
    void audio.resume()
    for (const [frequency, delay] of CUES[cue]) {
      const start = audio.currentTime + delay
      const oscillator = audio.createOscillator()
      const gain = audio.createGain()
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(LOUDNESS[cue], start + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22)
      oscillator.connect(gain).connect(audio.destination)
      oscillator.start(start)
      oscillator.stop(start + 0.24)
    }
  } catch {
    // No audio device. A missing sound is not worth an error message.
  }
}

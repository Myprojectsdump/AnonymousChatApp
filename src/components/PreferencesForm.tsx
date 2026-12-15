import { ChevronDown, Crown, Eye, Lock, Plus, ShieldCheck, X } from 'lucide-react'
import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useStore } from '../hooks/useStore.ts'
import { SUGGESTED_INTERESTS, fetchTrendingInterests } from '../lib/matchmaking.ts'
import { preferences } from '../lib/preferences.ts'
import { premium } from '../lib/premium.ts'
import {
  GENDERS,
  MAX_INTERESTS,
  MAX_INTEREST_LENGTH,
  REGIONS,
  SEEKING_GENDERS,
  getActiveInterests,
  normalizeInterests,
  type DeviceProfile,
  type ProfilePatch,
  type Region,
} from '../lib/storage.ts'
import { formatUntil } from '../lib/time.ts'
import { SlidingPill } from './SlidingPill.tsx'
import { useShell } from './shell.ts'
import type { Gender, InterestAudience, SeekingGender, TrendingInterest } from '../types/database.ts'

const GENDER_LABELS: Record<Gender, string> = {
  male: 'Male',
  female: 'Female',
  nonbinary: 'Non-binary',
  unspecified: 'Unspecified',
}
const SEEKING_LABELS: Record<SeekingGender, string> = {
  any: 'Any',
  male: 'Male',
  female: 'Female',
  nonbinary: 'Non-binary',
}
const REGION_LABELS: Record<Region, string> = {
  GLOBAL: 'Global',
  NORTH_AMERICA: 'North America',
  EUROPE: 'Europe',
  ASIA: 'Asia',
  SOUTH_AMERICA: 'South America',
  OCEANIA: 'Oceania',
  AFRICA: 'Africa',
}

const TRENDING_REFRESH_MS = 20_000
const MIN_TRENDING_TAGS = 8

type PillGroupProps<T extends string> = {
  legend: string
  options: readonly T[]
  labels: Record<T, string>
  value: T
  onChange: (value: T) => void
  /** Everything but the first option is Premium. Choosing it explains that instead. */
  onLocked?: (() => void) | null
}

function PillGroup<T extends string>({ legend, options, labels, value, onChange, onLocked = null }: PillGroupProps<T>) {
  const name = useId()
  return (
    <fieldset className="@container min-w-0">
      <legend className="field-label">{legend}</legend>
      {/* By the room it has, not by the screen: the sidebar can take some of that away. */}
      <div className="segmented grid-cols-2 @min-[23rem]:grid-cols-[repeat(4,auto)]">
        <SlidingPill />
        {options.map((option, index) => (
          <label key={option} className="segment">
            <input
              type="radio"
              name={name}
              checked={value === option}
              onChange={() => (onLocked && index > 0 ? onLocked() : onChange(option))}
              className="sr-only"
            />
            {labels[option]}
            {onLocked && index > 0 && (
              <>
                <Lock aria-hidden className="size-3.5 text-amber" />
                <span className="sr-only">, Premium</span>
              </>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const PEOPLE: Record<Exclude<SeekingGender, 'any'>, string> = {
  male: 'men',
  female: 'women',
  nonbinary: 'non-binary people',
}

/** Says in plain words who can turn up. The database applies the same rule. */
function matchPromise(gender: Gender, seeking: SeekingGender): string {
  if (seeking === 'any') return 'You can meet anyone. Every match is a surprise.'
  const open = gender === 'unspecified' ? 'are open to everyone' : `are open to meeting ${PEOPLE[gender]}`
  return `You will only meet ${PEOPLE[seeking]} who ${open}.`
}

function MatchPromise({ gender, seekingGender }: Pick<DeviceProfile, 'gender' | 'seekingGender'>) {
  return (
    <div role="status" className="flex gap-2.5 rounded-2xl bg-emerald/10 px-3.5 py-2.5 text-sm">
      <ShieldCheck aria-hidden className="mt-0.5 size-4.5 shrink-0 text-emerald-soft" />
      <p>
        {matchPromise(gender, seekingGender)}
        {gender === 'unspecified' && (
          <span className="text-ink-muted"> Choose “I am” to be found by more people.</span>
        )}
      </p>
    </div>
  )
}

/** A part of the form that folds away and stays the way it was left. */
function FoldingSection({
  title,
  summary,
  preference,
  children,
}: {
  title: string
  /** What is chosen inside, shown while it is closed. */
  summary: string
  preference: 'showInterests' | 'showRegion'
  children: ReactNode
}) {
  const open = useStore(preferences)[preference]
  const contentId = useId()
  return (
    <section className="border-t border-line pt-2">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => preferences.set({ [preference]: !open })}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl text-left"
        >
          <span className="font-semibold">{title}</span>
          <span className="min-w-0 flex-1 truncate text-right text-sm text-ink-muted">{open ? '' : summary}</span>
          <ChevronDown
            aria-hidden
            className={`size-5 shrink-0 text-ink-muted transition-transform duration-500 ease-(--spring) ${open ? 'rotate-180' : ''}`}
          />
        </button>
      </h3>
      <div id={contentId} hidden={!open} className="rise-in pt-1 pb-2">
        {children}
      </div>
    </section>
  )
}

/** Polls while the form is on screen, and pauses while the tab is hidden. */
function useTrendingInterests(): TrendingInterest[] {
  const [trending, setTrending] = useState<TrendingInterest[]>([])
  useEffect(() => {
    let cancelled = false
    const load = () => {
      if (document.visibilityState === 'hidden') return
      fetchTrendingInterests().then(
        (next) => {
          if (!cancelled) setTrending(next)
        },
        // Trending tags are optional. The suggestions stay on screen without them.
        () => undefined,
      )
    }
    load()
    const timer = setInterval(load, TRENDING_REFRESH_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [])
  return trending
}

type PreferencesFormProps = {
  profile: DeviceProfile
  onChange: (patch: ProfilePatch) => void
}

function InterestPicker({ profile, onChange }: PreferencesFormProps) {
  const { interests, pausedInterests } = profile
  const [draft, setDraft] = useState('')
  const hintId = useId()
  const trending = useTrendingInterests()
  const full = interests.length >= MAX_INTERESTS

  const trendingTags = trending.map((item) => item.interest)
  const suggestions = [
    ...trending,
    ...SUGGESTED_INTERESTS.filter((tag) => !trendingTags.includes(tag))
      .slice(0, Math.max(0, MIN_TRENDING_TAGS - trending.length))
      .map((interest) => ({ interest, active_count: 0 })),
  ]

  function add(text: string) {
    const tags = normalizeInterests(text.split(','))
    setDraft('')
    if (tags.length === 0) return
    onChange({
      interests: [...interests, ...tags],
      // Adding a tag that is already listed but paused switches it back on.
      pausedInterests: pausedInterests.filter((tag) => !tags.includes(tag)),
    })
  }

  function remove(tag: string) {
    onChange({ interests: interests.filter((item) => item !== tag) })
  }

  function togglePaused(tag: string) {
    onChange({
      pausedInterests: pausedInterests.includes(tag)
        ? pausedInterests.filter((item) => item !== tag)
        : [...pausedInterests, tag],
    })
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      add(draft)
    }
  }

  return (
    <div>
      <div className="text-box flex flex-wrap gap-2 rounded-2xl p-2.5 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-cyan">
        {interests.map((tag) => {
          const paused = pausedInterests.includes(tag)
          return (
            <span
              key={tag}
              className={`flex max-w-full items-center rounded-full border text-sm ${
                paused
                  ? 'border-dashed border-line-strong text-ink-muted'
                  : 'border-cyan/45 bg-cyan/18 text-ink'
              }`}
            >
              <button
                type="button"
                aria-pressed={!paused}
                title={paused ? 'Paused. Select to use it again' : 'Select to pause'}
                onClick={() => togglePaused(tag)}
                className="min-h-9 truncate rounded-l-full pointer-coarse:min-h-11 pointer-coarse:min-w-11 pr-1 pl-3.5"
              >
                {tag}
              </button>
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                onClick={() => remove(tag)}
                className="grid min-h-9 w-8 shrink-0 pointer-coarse:min-h-11 pointer-coarse:w-11 place-items-center rounded-r-full text-ink-muted hover:text-ink"
              >
                <X aria-hidden className="size-3.5" />
              </button>
            </span>
          )
        })}
        <input
          aria-label="Talk about"
          value={draft}
          disabled={full}
          maxLength={MAX_INTEREST_LENGTH * 4}
          aria-describedby={hintId}
          autoComplete="off"
          autoCapitalize="none"
          enterKeyHint="done"
          placeholder={full ? '' : interests.length ? 'Add another' : 'Type an interest'}
          onChange={(event) => {
            const { value } = event.target
            if (value.includes(',')) add(value)
            else setDraft(value)
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => add(draft)}
          className="min-h-9 min-w-32 pointer-coarse:min-h-11 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-ink-muted sm:text-sm"
        />
      </div>
      <p id={hintId} className="mt-2 text-sm text-ink-muted">
        {full
          ? `That is the maximum of ${MAX_INTERESTS}. Remove one to add another.`
          : interests.length
            ? 'Select a tag to pause it without removing it.'
            : 'Press Enter or comma to add each one. Leave it empty to match on anything.'}
      </p>

      <h4 className="field-label mt-4">
        {trending.length > 0 ? 'Trending now' : 'Ideas to start with'}
      </h4>
      <ul className="flex flex-wrap gap-2">
        {suggestions.map(({ interest, active_count: count }) => {
          const listed = interests.includes(interest)
          const active = listed && !pausedInterests.includes(interest)
          return (
            <li key={interest} className="max-w-full">
              <button
                type="button"
                aria-pressed={active}
                disabled={full && !listed}
                onClick={() => (active ? togglePaused(interest) : add(interest))}
                className={`flex min-h-9 max-w-full pointer-coarse:min-h-11 items-center gap-1.5 rounded-full px-3.5 text-sm transition-colors disabled:opacity-50 ${
                  active ? 'bg-cyan/18 text-cyan' : 'bg-surface-raised text-ink hover:bg-line-strong'
                }`}
              >
                {!listed && <Plus aria-hidden className="size-3.5 shrink-0 text-ink-muted" />}
                <span className="truncate">{interest}</span>
                {count > 0 && (
                  <span className="text-ink-muted tabular-nums">
                    {count}
                    <span className="sr-only"> waiting</span>
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Filters and interests, shared by the lobby and the live "edit while searching" panel. */
const AUDIENCE_NOTES: Record<InterestAudience, string> = {
  everyone: 'Everyone you chat with can see these.',
  friends: 'Only your friends can see these.',
  nobody: 'No one can see these.',
}

export function PreferencesForm({ profile, onChange }: PreferencesFormProps) {
  const { openSettings, openPremium } = useShell()
  const { until } = useStore(premium)
  return (
    <div className="space-y-4">
      <PillGroup
        legend="I am"
        options={GENDERS}
        labels={GENDER_LABELS}
        value={profile.gender}
        onChange={(gender) => onChange({ gender })}
      />
      <PillGroup
        legend="Looking for"
        options={SEEKING_GENDERS}
        labels={SEEKING_LABELS}
        value={until ? profile.seekingGender : 'any'}
        onChange={(seekingGender) => onChange({ seekingGender })}
        onLocked={until ? null : openPremium}
      />
      <button
        type="button"
        onClick={openPremium}
        className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-amber/30 bg-amber/8 px-3.5 py-2 text-left text-sm transition-colors hover:bg-amber/15"
      >
        <Crown aria-hidden className="size-5 shrink-0 text-amber" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-amber">{until ? 'Premium is on' : 'Get Premium'}</span>
          <span className="block text-ink-muted">
            {until ? `Until ${formatUntil(until)}` : 'Pick who you meet. Free when you invite two friends.'}
          </span>
        </span>
      </button>
      <MatchPromise gender={profile.gender} seekingGender={until ? profile.seekingGender : 'any'} />
      <FoldingSection
        title="Talk about"
        summary={getActiveInterests(profile).join(', ') || 'Anything'}
        preference="showInterests"
      >
        <InterestPicker profile={profile} onChange={onChange} />
        <p className="mt-3 flex items-center gap-2 text-sm text-ink-muted">
          <Eye aria-hidden className="size-4 shrink-0" />
          <span className="flex-1">{AUDIENCE_NOTES[profile.interestsVisibleTo]}</span>
          <button type="button" onClick={openSettings} className="tap min-h-9 px-1 font-semibold text-cyan hover:underline">
            Change
          </button>
        </p>
      </FoldingSection>
      <FoldingSection title="Region" summary={REGION_LABELS[profile.region]} preference="showRegion">
        <select
          aria-label="Region"
          value={profile.region}
          onChange={(event) => {
            const region = REGIONS.find((item) => item === event.target.value)
            if (region) onChange({ region })
          }}
          className="min-h-12 w-full rounded-2xl border-r-12 border-transparent bg-canvas px-4 outline-1 outline-line-strong text-base sm:text-sm"
        >
          {REGIONS.map((region) => (
            <option key={region} value={region}>
              {REGION_LABELS[region]}
            </option>
          ))}
        </select>
        <p className="mt-2 text-sm text-ink-muted">
          People in your region come first. You can still meet others.
        </p>
      </FoldingSection>
    </div>
  )
}

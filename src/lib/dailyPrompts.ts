/**
 * Tonight's Vibe: one question and one small poll a day, the same for everybody in the world.
 *
 * Everything here follows from the UTC date alone, so nothing has to be published or looked
 * after. Adding questions at the end changes which one comes when, but never breaks a day.
 */

export type DailyPrompt = {
  /** Open, so that it makes a good first message. */
  question: string
  /** The same subject as a choice between two. */
  poll: string
  options: readonly [string, string]
}

/** Everyone who joins tonight's topic searches with this one tag, whatever the question is. */
export const TONIGHT_TAG = 'tonight-vibe'

const DAY_MS = 86_400_000

export const DAILY_PROMPTS: readonly DailyPrompt[] = [
  { question: 'What song do you only play when nobody else can hear it?', poll: 'Your guilty-pleasure song', options: ['I own it proudly', 'Headphones only'] },
  { question: 'Which small decision changed your life the most?', poll: 'Big changes come from', options: ['Careful plans', 'Lucky accidents'] },
  { question: 'What is the best meal you have ever had, and who was there?', poll: 'What makes a meal unforgettable?', options: ['The food', 'The people'] },
  { question: 'If tonight had no tomorrow morning, what would you do with it?', poll: 'A night without consequences', options: ['Out until sunrise', 'Home, fully at peace'] },
  { question: 'What did you believe as a child that still makes you laugh?', poll: 'As a child you were', options: ['The quiet watcher', 'The little troublemaker'] },
  { question: 'Which place feels like home, even though you never lived there?', poll: 'Home is more of a', options: ['Place', 'Person'] },
  { question: 'What would you do all day if money did not matter?', poll: 'Enough money for life. You', options: ['Still work on something', 'Never work again'] },
  { question: 'What is something kind a stranger once did for you?', poll: 'Strangers are mostly', options: ['Kinder than we think', 'Best left alone'] },
  { question: 'Which film could you watch again tonight from the first minute?', poll: 'Movie night means', options: ['An old favourite', 'Something new'] },
  { question: 'What are you secretly very good at?', poll: 'Better to be', options: ['Great at one thing', 'Good at many'] },
  { question: 'Which year of your life would you live again, and why?', poll: 'With a time machine you go to the', options: ['Past', 'Future'] },
  { question: 'What do you do when you cannot fall asleep?', poll: 'It is 3 a.m. and you are awake', options: ['Overthinking', 'Scrolling'] },
  { question: 'What is the best advice you ever ignored?', poll: 'You trust your', options: ['Head', 'Gut'] },
  { question: 'Which rule did you grow up with that others find strange?', poll: 'House rules are there to be', options: ['Kept', 'Bent'] },
  { question: 'What would your friends say you talk about too much?', poll: 'In a conversation you are the', options: ['Talker', 'Listener'] },
  { question: 'If you could be fluent in one more language by morning, which one?', poll: 'Pick one for free', options: ['Every language', 'Every instrument'] },
  { question: 'What is a hill you will happily die on?', poll: 'In an argument you', options: ['Argue to the end', 'Let it go'] },
  { question: 'Which smell takes you straight back to another time?', poll: 'The stronger memory', options: ['A smell', 'A song'] },
  { question: 'What have you changed your mind about in the last few years?', poll: 'People really change', options: ['Yes, they do', 'Not at the core'] },
  { question: 'What would you put in a museum about your life?', poll: 'You keep old things', options: ['All of them', 'Almost none'] },
  { question: 'Who was your first hero, real or made up?', poll: 'The better character', options: ['The hero', 'The villain'] },
  { question: 'What is the furthest you have ever gone for love or friendship?', poll: 'Distance in love', options: ['Can work', 'Never again'] },
  { question: 'What is a habit you are proud you kept, or proud you quit?', poll: 'Harder to do', options: ['Start a good habit', 'Quit a bad one'] },
  { question: 'If your week were a film genre, which one would it be?', poll: 'Your week so far', options: ['Comedy', 'Survival film'] },
  { question: 'What tiny thing makes a person instantly likeable?', poll: 'First impressions are', options: ['Usually right', 'Usually wrong'] },
  { question: 'Which app would you delete from the whole world?', poll: 'A month without social media', options: ['Easily', 'Not a chance'] },
  { question: 'What is the strangest coincidence that ever happened to you?', poll: 'Things happen', options: ['For a reason', 'At random'] },
  { question: 'What would you tell yourself from ten years ago in one sentence?', poll: 'Your younger self would be', options: ['Impressed', 'Very surprised'] },
  { question: 'Which food did you hate once and love now?', poll: 'Pineapple on pizza', options: ['Obviously', 'A crime'] },
  { question: 'What is the last thing that made you laugh until it hurt?', poll: 'The best kind of humour', options: ['Dry', 'Completely silly'] },
  { question: 'What question do you wish people asked you more often?', poll: 'You would rather be', options: ['Understood', 'Admired'] },
  { question: 'Where would you go if you had to leave in one hour?', poll: 'You travel with', options: ['A full plan', 'One bag and hope'] },
  { question: 'What is worth paying more for, every single time?', poll: 'You spend on', options: ['Things', 'Experiences'] },
  { question: 'What did your last job, class or boss teach you by accident?', poll: 'You work best', options: ['Alone', 'In a team'] },
  { question: 'Which sound instantly calms you down?', poll: 'Perfect weather for the night', options: ['Heavy rain', 'A clear sky'] },
  { question: 'What would you do first if you were invisible for a day?', poll: 'The better power', options: ['Invisibility', 'Reading minds'] },
  { question: 'Which book, game or series changed how you see things?', poll: 'The story you stay in longest', options: ['A book', 'A game'] },
  { question: 'What do you miss about being bored as a kid?', poll: 'A whole day with nothing to do', options: ['Heaven', 'Torture'] },
  { question: 'What is the bravest thing you did that nobody noticed?', poll: 'Scarier', options: ['Speaking on stage', 'Saying how you feel'] },
  { question: 'Which tradition would you start if everyone had to join in?', poll: 'Birthdays are for', options: ['A big party', 'A quiet day'] },
  { question: 'What is your most useless talent?', poll: 'At a party you are near', options: ['The dance floor', 'The snacks'] },
  { question: 'Who do you think of when you hear the word home?', poll: 'You grew up and', options: ['Moved away', 'Stayed close'] },
  { question: 'What is something everyone seems to enjoy except you?', poll: 'Popular things are', options: ['Popular for a reason', 'Mostly overrated'] },
  { question: 'If you could ask the future one question, what would it be?', poll: 'Would you want to know your future?', options: ['Tell me everything', 'Never'] },
  { question: 'What is the best compliment you ever got?', poll: 'Compliments make you', options: ['Glow', 'Hide'] },
  { question: 'Which of your plans failed and turned out better that way?', poll: 'Plans are', options: ['Essential', 'A suggestion'] },
  { question: 'What would be on your table for a last dinner on Earth?', poll: 'One taste for the rest of your life', options: ['Sweet', 'Salty'] },
  { question: 'When did you last do something for the first time?', poll: 'Jump out of a plane, with a parachute', options: ['Already packed', 'Not in this life'] },
  { question: 'What do people usually get wrong about where you are from?', poll: 'You belong in', options: ['A big city', 'A small town'] },
  { question: 'What is one thing you would never delete from your phone?', poll: 'Your photos are', options: ['Neatly sorted', 'Pure chaos'] },
  { question: 'Which animal would be the worst if it could talk?', poll: 'The better company', options: ['Cats', 'Dogs'] },
  { question: 'What is a message you wrote and never sent?', poll: 'Unsent messages', options: ['Better unsent', 'I regret one'] },
  { question: 'What does a perfect ordinary day look like for you?', poll: 'You come alive in the', options: ['Morning', 'Night'] },
  { question: 'Which skill should everyone learn before they turn twenty?', poll: 'School prepared you for life', options: ['More or less', 'Not at all'] },
  { question: 'If you opened a tiny shop, what would it sell?', poll: 'You would rather run', options: ['A café', 'A bookshop'] },
  { question: 'What is a mystery about your family that you never solved?', poll: 'Old family secrets', options: ['Tell me all', 'Leave them buried'] },
  { question: 'What were you doing the last time you lost track of time?', poll: 'Time flies when you', options: ['Make something', 'Talk to someone'] },
  { question: 'Which fear did you get over, and how?', poll: 'Alone in the dark', options: ['Peaceful', 'Absolutely not'] },
  { question: 'What would you like to be known for one day?', poll: 'Better to be', options: ['Remembered', 'Happy and unknown'] },
  { question: 'What is the story behind your longest friendship?', poll: 'Friends', options: ['A few close ones', 'The more the better'] },
]

/** Days since 1 January 1970, UTC. */
function dayNumber(at: number): number {
  return Math.floor(at / DAY_MS)
}

/** The UTC day as YYYY-MM-DD, which is also what the poll is stored under. */
export function utcDay(at: number): string {
  return new Date(at).toISOString().slice(0, 10)
}

export function promptAt(at: number): DailyPrompt {
  return DAILY_PROMPTS[dayNumber(at) % DAILY_PROMPTS.length]!
}

/** Tonight's tag is for computers. People read its name. */
export function interestLabel(tag: string): string {
  return tag === TONIGHT_TAG ? 'Tonight’s Vibe' : tag
}

// -----------------------------------------------------------------------------
// Peak hours
// -----------------------------------------------------------------------------

/**
 * Two hours each, as the UTC hour they begin. They are late evening in South Asia, in Europe
 * and in the Americas. Everybody is invited to all three, so that people arrive together.
 */
const PEAK_STARTS_UTC = [2, 16, 20] as const
const PEAK_HOURS = 2
const HOUR_MS = 3_600_000

export type PeakStatus = { live: true; until: number } | { live: false; next: number }

export function peakAt(at: number): PeakStatus {
  const midnight = dayNumber(at) * DAY_MS
  for (const hour of PEAK_STARTS_UTC) {
    const start = midnight + hour * HOUR_MS
    if (at < start) return { live: false, next: start }
    if (at < start + PEAK_HOURS * HOUR_MS) return { live: true, until: start + PEAK_HOURS * HOUR_MS }
  }
  return { live: false, next: midnight + DAY_MS + PEAK_STARTS_UTC[0] * HOUR_MS }
}

/** "2h 14m", and "1m" during the last minute. */
export function formatWait(milliseconds: number): string {
  const minutes = Math.max(1, Math.ceil(milliseconds / 60_000))
  const hours = Math.floor(minutes / 60)
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

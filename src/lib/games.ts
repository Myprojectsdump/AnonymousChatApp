/**
 * The games in the chat. Each one is a card with a few choices. Both people pick in secret, and
 * both picks appear once the second one is in.
 */
import { CULTURE_QUIZ, EMOJI_RIDDLES, SAME_MIND, type QuizCard } from './assets.ts'
import type { IcebreakerGame, MessageBody } from './crypto.ts'

export type GameCard = Extract<MessageBody, { type: 'icebreaker_prompt' }>

export const GAME_NAMES: Record<IcebreakerGame, string> = {
  wyr: 'Would You Rather',
  '2t1l': '2 Truths 1 Lie',
  rps: 'Rock Paper Scissors',
  mind: 'Same Mind',
  quiz: 'Quick Quiz',
  riddle: 'Emoji Riddle',
}

/** Games that start at once. The other two are set up in a dialog first. */
export type InstantGame = Exclude<IcebreakerGame, 'wyr' | '2t1l'>

export function isInstant(game: IcebreakerGame): game is InstantGame {
  return game !== 'wyr' && game !== '2t1l'
}

const HANDS = ['🪨 Rock', '📄 Paper', '✂️ Scissors']
const BEATS = ['Rock beats scissors', 'Paper beats rock', 'Scissors beat paper']

/** A random one that this chat has not had yet, for as long as there are any. */
function pickNew<T extends { id: string }>(all: readonly T[], used: ReadonlySet<string>): T {
  const unused = all.filter((item) => !used.has(item.id))
  const pool = unused.length > 0 ? unused : all
  return pool[Math.floor(Math.random() * pool.length)]!
}

export function dealCard(game: InstantGame, used: ReadonlySet<string>): GameCard {
  const card = (promptId: string, question: string, options: readonly string[]): GameCard => ({
    type: 'icebreaker_prompt',
    game,
    promptId,
    question,
    options: [...options],
  })
  switch (game) {
    case 'rps':
      return card('rps', 'Rock, paper, scissors!', HANDS)
    case 'mind': {
      const { id, question, options } = pickNew(SAME_MIND, used)
      return card(id, question, options)
    }
    case 'quiz': {
      const { id, question, options } = pickNew(CULTURE_QUIZ, used)
      return card(id, question, options)
    }
    case 'riddle': {
      const { id, question, options } = pickNew(EMOJI_RIDDLES, used)
      return card(id, question, options)
    }
  }
}

/**
 * The right answer to a quiz or a riddle, from this app's own list and never from the other
 * person's message. Null for every other game, and for a question this version does not know.
 */
export function rightAnswer(card: GameCard): number | null {
  if (card.game !== 'quiz' && card.game !== 'riddle') return null
  const list: readonly QuizCard[] = card.game === 'quiz' ? CULTURE_QUIZ : EMOJI_RIDDLES
  const known = list.find((item) => item.id === card.promptId && item.question === card.question)
  const index = known ? card.options.indexOf(known.options[known.answer] ?? '') : -1
  return index === -1 ? null : index
}

/** One line once both picks are in. `mine` says whether this person sent the card. */
export function describeResult(card: GameCard, mine: boolean, myPick: number, theirPick: number): string {
  const same = myPick === theirPick
  switch (card.game) {
    case 'wyr':
      return same ? 'You picked the same one!' : 'You two disagree. Discuss.'
    case '2t1l':
      if (mine) return same ? 'They caught your lie' : 'You fooled them!'
      return same ? 'You caught the lie!' : 'You got fooled'
    case 'rps': {
      if (same) return 'A draw!'
      const won = (myPick - theirPick + 3) % 3 === 1
      return `${BEATS[won ? myPick : theirPick]}. ${won ? 'You win!' : 'They win!'}`
    }
    case 'mind':
      return same ? 'Same mind!' : 'Different minds this time'
    case 'quiz':
    case 'riddle': {
      const right = rightAnswer(card)
      if (right === null) return same ? 'You picked the same one!' : 'You picked different ones'
      if (myPick === right) return theirPick === right ? 'You both got it!' : 'You got it, they did not'
      return theirPick === right ? 'They got it this time' : 'Neither of you got it'
    }
  }
}

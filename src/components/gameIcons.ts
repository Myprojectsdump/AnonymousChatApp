import { Brain, Clapperboard, Dices, Drama, Hand, Lightbulb, type LucideIcon } from 'lucide-react'
import type { IcebreakerGame } from '../lib/crypto.ts'

export const GAME_ICONS: Record<IcebreakerGame, LucideIcon> = {
  rps: Hand,
  mind: Brain,
  quiz: Lightbulb,
  riddle: Clapperboard,
  wyr: Dices,
  '2t1l': Drama,
}

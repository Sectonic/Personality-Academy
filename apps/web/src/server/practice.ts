import { randomInt } from 'node:crypto'
import { z } from 'zod'
import type { Exercise } from '../contracts'

const short = z.string().trim().min(1).max(240)
export const practiceSchema = z.object({
  steps: z
    .array(
      z.object({
        observation: short.describe('One concrete observation or premise, without giving away the answer.'),
        prompted: z
          .boolean()
          .optional()
          .describe('Only for behavior clues. True for a direct request, false for spontaneous behavior. Omit for conceptual questions.'),
        question: short,
        options: z.array(short.describe('Prefer a brief phrase, usually under 90 characters.')).min(2).max(4),
        answer: short.describe('Copy the single best option exactly.'),
        why: short.describe('Explain the evidence and contrast the nearest distractor.'),
      }),
    )
    .min(1)
    .max(4),
  read: short.describe('A brief takeaway. State which conclusions remain uncertain.'),
})

export function exerciseFrom({ steps, read }: z.infer<typeof practiceSchema>): Exercise | null {
  if (steps.some((s) => !s.options.includes(s.answer) || new Set(s.options).size !== s.options.length)) return null
  // Persist one ordering. Keep consecutive answers in different positions when possible.
  let last = -1
  return {
    clues: steps.map(({ observation, prompted }) => ({ text: observation, prompted })),
    steps: steps.map(({ question, options, answer, why }, clue) => {
      const choices = options.filter((o) => o !== answer)
      for (let i = choices.length - 1; i > 0; i--) {
        const j = randomInt(i + 1)
        ;[choices[i], choices[j]] = [choices[j], choices[i]]
      }
      const slots = options.map((_, i) => i).filter((i) => i !== last)
      last = slots[randomInt(slots.length)]
      choices.splice(last, 0, answer)
      return { clue, question, options: choices, answer, why }
    }),
    read,
  }
}

export function wantsPractice(text: string) {
  if (/\b(?:don.t|do not|no)\s+(?:give me |show me |a |an )?(?:quiz|test|exercise|teach|practice)/i.test(text)) return false
  if (
    /\b(?:quiz me|test me|give me (?:an? )?(?:exercise|quiz|practice|challenge)|practice typing|learn (?:how to type|typing))\b/i.test(text)
  )
    return true
  return /\b(?:(?:teach|show|help) me (?:how to |to |learn to )type|(?:walk|guide) me through typing|teach me typing)\b/i.test(text)
}

// Practice or coaching requests should not auto-open a directory type card.
export function wantsTypingPractice(text: string) {
  if (/\b(?:type me|typing myself|my own type)\b/i.test(text)) return false
  if (wantsPractice(text) && /\btyp(?:e|ing)\b/i.test(text)) return true
  return /\b(?:help me type|learn to type|practice typing|quiz me on typing)\b/i.test(text)
}

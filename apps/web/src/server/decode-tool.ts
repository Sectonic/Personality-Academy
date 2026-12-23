import { tool } from 'ai'
import { z } from 'zod'
import { decodeType } from '../decode'
import { resolveSubject } from './spectra'

export const decodeTool = tool({
  description:
    'Work out the exact structure of complete OPS types: function slots 1–4 with Savior or Demon, first and last Animal, Info or Energy dominance, single and double activated functions, modalities, and whether it is a Glass Lizard with the reason. Always call this before you decode, label, break down or check any part of a full type code, and use its values as they are. Returns facts to you only. Nothing is shown to the user. Accepts full codes such as FM Te/Ni BS/P(C), or full names from the directory.',
  inputSchema: z.object({ types: z.array(z.string().trim().min(1).max(100)).min(1).max(6) }),
  execute: async ({ types }) => {
    const subjects = await Promise.all(types.map(resolveSubject))
    return subjects.map((subject, i) => {
      if (subject?.kind === 'type') return decodeType(subject.type)
      if (subject?.kind === 'person' && subject.person.type) return { name: subject.person.name, ...decodeType(subject.person.type) }
      return { input: types[i], unavailable: 'Not a complete, legal type code or a person with one on record. Ask, never guess the missing parts.' }
    })
  },
})

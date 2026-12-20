import { findLesson } from './lessons'
import { z } from 'zod'

const overviewChart = z.object({
  dimension: z.enum(['family', 'firstAnimal', 'type']),
  labels: z.array(z.string().trim().min(1).max(45)).min(1).max(12),
  counts: z.array(z.number().int().nonnegative()).min(1).max(12),
  total: z.number().int().positive(),
}).strict().refine(c => c.labels.length === c.counts.length && c.counts.reduce((a,b) => a+b, 0) <= c.total)

export const entryContext = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('lesson'), id: z.string().max(96).refine(id => !!findLesson(id)), covered: z.array(z.number().int().min(0).max(31)).max(32) }).strict(),
  z.object({ kind: z.literal('analytics'), charts: z.array(overviewChart).max(3).refine(rows => rows.length === 0 || rows.length === 3) }).strict(),
  z.object({ kind: z.literal('chart'), summary: z.string().trim().min(1).max(2500) }).strict(),
  z.object({
    kind: z.literal('search'),
    page: z.number().int().min(0).max(100000),
    people: z.array(z.string().trim().min(1).max(250)).max(60),
  }).strict(),
])
export type EntryContext = z.infer<typeof entryContext>

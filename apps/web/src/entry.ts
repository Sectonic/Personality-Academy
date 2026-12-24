import { findLesson } from './lessons'
import { NAME_MAX, OPTIONS } from './search-filter'
import type { Filter } from './search-filter'
import { QUERY_MAX, TRAIT } from './type-query'
import { z } from 'zod'

const overviewChart = z.object({
  dimension: z.enum(['family', 'firstAnimal', 'type']),
  labels: z.array(z.string().trim().min(1).max(45)).min(1).max(12),
  counts: z.array(z.number().int().nonnegative()).min(1).max(12),
  total: z.number().int().positive(),
}).strict().refine(c => c.labels.length === c.counts.length && c.counts.reduce((a,b) => a+b, 0) <= c.total)

// One filter read from a query. Only traits that exist are taken.
export const wanted = z.object({ id: z.string().max(32).refine((id) => TRAIT.has(id)), not: z.boolean() }).strict()

// The switches Type Search had before it took plain language. Chats that began there still hold them.
const searchFilter = z.object({
  ...Object.fromEntries(Object.entries(OPTIONS).map(([id, options]) => [id, z.literal([...options]).optional()])),
  name: z.string().trim().min(1).max(NAME_MAX).optional(),
}).strict() as unknown as z.ZodType<Filter>

export const entryContext = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('lesson'), id: z.string().max(96).refine(id => !!findLesson(id)), covered: z.array(z.number().int().min(0).max(31)).max(32) }).strict(),
  z.object({ kind: z.literal('analytics'), charts: z.array(overviewChart).max(3).refine(rows => rows.length === 0 || rows.length === 3) }).strict(),
  z.object({ kind: z.literal('chart'), summary: z.string().trim().min(1).max(2500) }).strict(),
  z.object({
    kind: z.literal('search'),
    page: z.number().int().min(0).max(100000),
    people: z.array(z.string().trim().min(1).max(250)).max(60),
    // What was filtered on when the chat began, and how many people that left in the whole directory.
    filter: searchFilter.optional(),
    asked: z.object({ q: z.string().trim().min(1).max(QUERY_MAX), wishes: z.array(wanted).max(24), name: z.string().trim().min(1).max(QUERY_MAX).optional() }).strict().optional(),
    total: z.number().int().min(0).max(1_000_000).optional(),
  }).strict(),
])
export type EntryContext = z.infer<typeof entryContext>

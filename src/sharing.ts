import type { Message } from './threads'

export type Snapshot = { title: string; messages: Message[]; createdAt: string }

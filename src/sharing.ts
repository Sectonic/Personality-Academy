import type { Origin } from './origin'
import type { Message } from './threads'

export type Snapshot = { entry?: Origin; title: string; messages: Message[]; createdAt: string }

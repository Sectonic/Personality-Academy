import { expect, test } from 'bun:test'
import { chatMode, flashModel } from './server/provider'

test('chat and usage default to Gemini without Tinker credentials', () => {
  expect(flashModel).toBe('gemini-3.8-flash')
  expect(chatMode({ GEMINI_API_KEY: 'test' })).toBe('gemini')
  expect(chatMode({ PA_CHAT_PROVIDER: 'gemini', GEMINI_API_KEY: 'test' })).toBe('gemini')
  expect(chatMode({ TINKER_API_KEY: 'test' })).toBe('local')
  expect(chatMode({ PA_CHAT_PROVIDER: 'inkling', TINKER_API_KEY: 'test' })).toBe('inkling')
  expect(chatMode({ PA_CHAT_PROVIDER: 'inkling', GEMINI_API_KEY: 'test' })).toBe('local')
})

import { expect, test } from 'bun:test'
import { chatMode, flashModel, googleProviderOptions, googleSafetySettings } from './server/provider'

test('chat and usage default to Gemini without Tinker credentials', () => {
  expect(flashModel).toBe('gemini-3.8-flash')
  expect(googleSafetySettings.map((setting) => setting.category)).toEqual([
    'HARM_CATEGORY_SEXUALLY_EXPLICIT',
    'HARM_CATEGORY_HARASSMENT',
    'HARM_CATEGORY_HATE_SPEECH',
    'HARM_CATEGORY_DANGEROUS_CONTENT',
  ])
  expect(googleSafetySettings.every((setting) => setting.threshold === 'BLOCK_NONE')).toBe(true)
  expect(googleProviderOptions.google.safetySettings).toHaveLength(4)
  expect(chatMode({ GEMINI_API_KEY: 'test' })).toBe('gemini')
  expect(chatMode({ PA_CHAT_PROVIDER: 'gemini', GEMINI_API_KEY: 'test' })).toBe('gemini')
  expect(chatMode({ TINKER_API_KEY: 'test' })).toBe('local')
  expect(chatMode({ PA_CHAT_PROVIDER: 'inkling', TINKER_API_KEY: 'test' })).toBe('inkling')
  expect(chatMode({ PA_CHAT_PROVIDER: 'inkling', GEMINI_API_KEY: 'test' })).toBe('local')
})

import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import type { DiscordAccount, DiscordProblem } from './contracts'
import { DiscordDetails } from './DiscordCard'

const none = () => {}
const view = (account: DiscordAccount, problem?: DiscordProblem) =>
  renderToStaticMarkup(<DiscordDetails account={account} problem={problem} busy={false} onConnect={none} onCheck={none} onUnlink={none} />)
const linked = { standing: 'linked', name: 'Nelly', avatar: null, absent: true, removable: true } as const
const words = (out: string) => out.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()

test('an unlinked account gets one line and one button', () => {
  expect(words(view({ standing: 'unlinked' }))).toBe('Unlock 200 messages/day when you’re in the PA server. Connect Discord')
})

test('a linked account shows who it is, its status and what to do next', () => {
  const out = view(linked)
  expect(words(out)).toBe('Nelly Not in server Join server (opens in a new tab) Re-check Disconnect')
  expect(out).toContain('href="https://discord.com/invite/s4v5yQdnE9"')
  // No answer from Discord yet is not the same as being absent.
  expect(words(view({ ...linked, absent: false }))).toContain('Not confirmed')
})

test('a verified member sees their status and no invitation', () => {
  expect(words(view({ ...linked, standing: 'verified', absent: false }))).toBe('Nelly In server Re-check membership Disconnect')
})

test('the Discord picture is shown when there is one', () => {
  const avatar = 'https://cdn.discordapp.com/avatars/1/abc.png?size=96'
  expect(view({ ...linked, avatar })).toContain(`src="${avatar}"`)
  expect(view(linked)).not.toContain('<img')
})

test('a rejected token offers to reconnect, and the only login cannot be removed', () => {
  expect(words(view(linked, 'reconnect'))).toBe('Nelly Not in server Reconnect Re-check Disconnect')
  const only = words(view({ ...linked, removable: false }))
  expect(only).not.toContain('Disconnect')
  expect(only).toContain('Set a password to disconnect')
})

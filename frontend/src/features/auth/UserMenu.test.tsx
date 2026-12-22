import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FollowTheme, THEME_KEY } from '../../lib/theme'
import { renderWithProviders } from '../../test/render'
import { storeSession } from '../../test/session'
import { json, stubApi } from '../../test/stubApi'
import { SESSION_KEY } from './session'
import { UserMenu } from './UserMenu'

const me = { email: 'sam.lee@example.com', name: 'Sam Lee', initials: 'SL' }

function open(reply: () => Response = () => json(me)) {
  stubApi(({ path }) => (path === '/me' ? reply() : new Response(null, { status: 204 })))
  renderWithProviders(
    <>
      <FollowTheme />
      <UserMenu />
    </>,
  )
  return userEvent.setup()
}

const button = () => screen.findByRole('button', { name: 'Account menu for Sam Lee, SL' })
const item = (name: string) => screen.getByRole('menuitem', { name })
const theme = (name: string) => screen.getByRole('menuitemradio', { name })

beforeEach(() => storeSession())
afterEach(() => vi.unstubAllGlobals())

describe('user menu', () => {
  it('AUTH-10 the button shows the initials, and names the person', async () => {
    open()
    expect(await button()).toHaveTextContent('SL')
  })

  it('AUTH-10 the menu shows the name and email, the three themes with the chosen one, and Sign out', async () => {
    const user = open()
    await user.click(await button())
    expect(screen.getByRole('menu')).toHaveTextContent('Sam Lee')
    expect(screen.getByRole('menu')).toHaveTextContent('sam.lee@example.com')
    expect(screen.getByRole('group', { name: 'Theme' })).toBeVisible()
    expect(screen.getAllByRole('menuitemradio').map((choice) => choice.textContent)).toEqual([
      'Light',
      'Dark',
      'System',
    ])
    expect(theme('Light')).toBeChecked()
    expect(theme('Dark')).not.toBeChecked()
    expect(item('Sign out')).toBeVisible()
  })

  it('AUTH-10 opens, moves and closes with the keyboard, and Escape gives focus back', async () => {
    const user = open()
    const initials = await button()
    initials.focus()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(theme('Light')).toHaveFocus())
    await user.keyboard('{ArrowDown}')
    expect(theme('Dark')).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(initials).toHaveFocus()
  })

  it.each(['Light', 'Dark', 'System'])('THM-2 choosing %s saves it and ticks it', async (name) => {
    localStorage.setItem(THEME_KEY, name === 'Light' ? 'dark' : 'light')
    const user = open()
    await user.click(await button())
    await user.click(theme(name))
    expect(localStorage.getItem(THEME_KEY)).toBe(name.toLowerCase())
    await user.click(await button())
    expect(theme(name)).toBeChecked()
  })

  it('AUTH-6 and THM-2 the theme and Sign out are there when the server cannot say who is signed in', async () => {
    const user = open(() => json({ detail: 'The database is busy.' }, 500))
    await user.click(await screen.findByRole('button', { name: 'Account menu' }))
    await waitFor(() => expect(screen.getByRole('menu')).toHaveTextContent('sam.lee@example.com'))
    expect(theme('Dark')).toBeVisible()
    expect(item('Sign out')).toBeVisible()
  })

  // Last: it ends the sign-in that the tests above are made with.
  it('AUTH-6 Sign out ends the sign-in on this browser', async () => {
    const user = open()
    await user.click(await button())
    await user.click(item('Sign out'))
    await waitFor(() => expect(localStorage.getItem(SESSION_KEY)).toBeNull())
  })
})

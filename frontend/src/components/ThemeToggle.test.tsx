import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Tooltip } from 'radix-ui'
import { describe, expect, it } from 'vitest'
import { THEME_KEY } from '../lib/theme'
import { ThemeToggle } from './ThemeToggle'

function open() {
  render(
    <Tooltip.Provider>
      <ThemeToggle />
    </Tooltip.Provider>,
  )
  return userEvent.setup()
}

const mode = () => document.documentElement.dataset.theme
const button = (name: string) => screen.getByRole('button', { name })

describe('ThemeToggle', () => {
  it('THM-2 a click switches the mode, and a second click switches back', async () => {
    const user = open()
    await user.click(button('Switch to dark mode'))
    expect(mode()).toBe('dark')
    await user.click(button('Switch to light mode'))
    expect(mode()).toBe('light')
  })

  it.each([
    ['light', 'Switch to dark mode'],
    ['dark', 'Switch to light mode'],
  ])('THM-2 the name and tooltip say what the button will do, in %s mode', async (saved, name) => {
    localStorage.setItem(THEME_KEY, saved)
    const user = open()
    await user.tab()
    expect(button(name)).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent(name)
  })
})

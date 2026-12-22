import { Check, LogOut, User } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useTheme, type ThemeChoice } from '../../lib/theme'
import { signOut, useSignIn } from './session'
import { useMe } from './useMe'

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

const row =
  'flex w-full cursor-pointer items-center justify-between gap-3 rounded-input px-3 py-2 select-none data-[highlighted]:bg-page'

/** Who is signed in, as far as it is known. Signing out must work even when the server can't say. */
function usePerson() {
  const signIn = useSignIn()
  const { data } = useMe()
  return data ?? { email: signIn.status === 'signedIn' ? signIn.email : '', name: null, initials: null }
}

/** The initials button of the top bar, and its menu (AUTH-10, THM-2). */
export function UserMenu() {
  const { email, name, initials } = usePerson()
  const [theme, setTheme] = useTheme()

  return (
    // Not modal: opening it must not move or lock the page behind it.
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={name ? `Account menu for ${name}, ${initials}` : 'Account menu'}
        className="grid size-10 place-items-center rounded-full bg-midnight text-[14px] font-semibold text-ink-on-dark"
      >
        {initials ?? <User size={18} aria-hidden="true" />}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 w-[240px] rounded-card bg-raised p-1.5 shadow-lift"
        >
          <DropdownMenu.Label className="px-3 py-2">
            {name ? <span className="block truncate font-semibold">{name}</span> : null}
            <span className="block truncate text-[12px] leading-4 text-muted">{email}</span>
          </DropdownMenu.Label>
          <DropdownMenu.Label className="type-caption px-3 pt-1 pb-1 text-muted">Theme</DropdownMenu.Label>
          <DropdownMenu.RadioGroup
            aria-label="Theme"
            value={theme}
            onValueChange={(value) => setTheme(value as ThemeChoice)}
          >
            {THEMES.map(({ value, label }) => (
              <DropdownMenu.RadioItem key={value} value={value} className={row}>
                {label}
                <DropdownMenu.ItemIndicator>
                  <Check size={16} aria-hidden="true" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Item className={`${row} mt-1.5`} onSelect={() => void signOut()}>
            Sign out
            <LogOut size={16} aria-hidden="true" className="text-muted" />
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../lib/theme'
import { IconButton } from './IconButton'

/** THM-2: switches between light and dark. The icon, name and tooltip show what a click will do. */
export function ThemeToggle({ className }: { className?: string }) {
  const [theme, toggle] = useTheme()
  const dark = theme === 'dark'
  const Icon = dark ? Sun : Moon
  return (
    <IconButton label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={toggle} className={className}>
      <Icon size={20} aria-hidden="true" />
    </IconButton>
  )
}

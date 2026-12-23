import { Columns3, LayoutDashboard, Users, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { MetaProvider, useMetaQuery } from '../api/meta'
import { cn } from '../lib/cn'
import { ErrorState } from './ErrorState'
import { DealsIcon, OrganizationIcon } from './icons'
import { LogoTile } from './LogoTile'
import { LoadingBlock, Skeleton } from './Skeleton'

type Section = { to: string; label: string; short?: string; Icon: LucideIcon; end?: boolean }

const SECTIONS: Section[] = [
  { to: '/', label: 'Dashboard', Icon: LayoutDashboard, end: true },
  // The rail is slim, so Organizations reads "Orgs" under its icon. The link's name is the full word.
  { to: '/organizations', label: 'Organizations', short: 'Orgs', Icon: OrganizationIcon },
  { to: '/contacts', label: 'Contacts', Icon: Users },
  { to: '/deals', label: 'Deals', Icon: DealsIcon },
  { to: '/pipeline', label: 'Pipeline', Icon: Columns3 },
]

function Rail() {
  return (
    // The wrapper is in the page color and sits above the content, so cards scrolled sideways on the pipeline pass behind the rail,
    // not over it and not through the gap beside it.
    <div className="sticky top-0 left-0 z-20 h-screen w-[104px] flex-none self-start bg-page after:absolute after:inset-y-0 after:left-full after:w-3 after:bg-page after:content-['']">
      <aside className="mt-4 ml-4 flex h-[calc(100vh-32px)] w-[88px] flex-col items-center gap-1 rounded-panel bg-panel py-4 shadow-panel">
        <LogoTile className="mb-5" />
        <nav aria-label="Sections" className="flex flex-col items-center gap-1">
          {SECTIONS.map(({ to, label, short, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              // The name holds the visible short word, so voice control can say it, and the full word (WCAG 2.5.3, spec 2.6).
              aria-label={short && short !== label ? `${short}, ${label}` : label}
              className={({ isActive }) =>
                cn(
                  'flex w-[72px] flex-col items-center gap-1 rounded-card pt-2.5 pb-2 text-[12px] leading-4 transition-colors duration-100',
                  isActive ? 'bg-primary font-semibold text-midnight' : 'font-medium text-muted hover:bg-page',
                )
              }
            >
              <Icon size={24} aria-hidden="true" />
              <span aria-hidden="true">{short ?? label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>
    </div>
  )
}

function PageLoading() {
  return (
    <LoadingBlock label="Loading" className="grid gap-5">
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-4 gap-5">
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
      <Skeleton className="h-72" />
    </LoadingBlock>
  )
}

type TopBarProps = {
  /** The search box, at the left. */
  search?: ReactNode
  /** The button for the person signed in, at the right. */
  account?: ReactNode
  /** The Copilot's button, left of the account. */
  assistant?: ReactNode
}

/** On the page background, with no fill and no line. It scrolls up with the page. */
function TopBar({ search, account, assistant, full }: TopBarProps & { full: boolean }) {
  return (
    <header
      className={cn(
        'z-30 mb-6 flex h-10 items-center justify-between gap-6',
        // Stays put beside the rail when the pipeline scrolls sideways. `100cqw` is the width of `main`.
        full ? 'sticky left-[136px] w-[100cqw]' : 'relative',
      )}
    >
      {search}
      <div className="ml-auto flex items-center gap-3">
        {assistant}
        {account}
      </div>
    </header>
  )
}

type Props = TopBarProps & {
  /** The panel beside the page. */
  aside?: ReactNode
}

export function AppShell({ search, account, assistant, aside }: Props) {
  const meta = useMetaQuery()
  const { pathname } = useLocation()
  // The pipeline uses the full width. Every other page is centred at 1440 px.
  const full = pathname.startsWith('/pipeline')

  return (
    <div className="flex min-h-screen">
      <Rail />
      <main className="@container min-w-0 flex-1 px-8 pt-4 pb-12">
        {/* On the pipeline this is as wide as the board, which gives the top bar something to stay put in. */}
        <div className={cn('mx-auto', full ? 'w-fit min-w-full' : 'w-full max-w-[1440px]')}>
          <TopBar search={search} account={account} assistant={assistant} full={full} />
          {/* Once loaded, the page stays. A later request that fails must not take away a half-filled form. */}
          {meta.data ? (
            <MetaProvider meta={meta.data}>
              <Outlet />
            </MetaProvider>
          ) : meta.isPending ? (
            <PageLoading />
          ) : (
            <ErrorState message={meta.error.message} onRetry={() => void meta.refetch()} />
          )}
        </div>
      </main>
      {aside}
    </div>
  )
}

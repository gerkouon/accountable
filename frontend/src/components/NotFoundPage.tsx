import { Link } from 'react-router'
import { usePageTitle } from '../lib/usePageTitle'
import { buttonClass } from './Button'

export function NotFoundPage({ what = 'Page' }: { what?: string }) {
  usePageTitle(`${what} not found`)
  return (
    <div className="mx-auto mt-16 flex max-w-[480px] flex-col items-center gap-4 rounded-panel bg-panel px-8 py-12 text-center shadow-panel">
      <h1 className="font-serif text-[34px] leading-10 font-normal">{what} not found</h1>
      <p className="text-muted">The address may be wrong, or the record may have been deleted.</p>
      <Link to="/" className={buttonClass('primary')}>
        Go to the dashboard
      </Link>
    </div>
  )
}

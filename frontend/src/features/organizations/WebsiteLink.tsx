import { websiteHref, websiteLabel } from '../../lib/format'

/** A website as a link. `example.com` opens `https://example.com` (spec 1.2). */
export function WebsiteLink({ website }: { website: string }) {
  return (
    <a
      href={websiteHref(website)}
      target="_blank"
      rel="noopener noreferrer"
      className="text-link underline-offset-2 hover:underline"
    >
      {websiteLabel(website)}
    </a>
  )
}

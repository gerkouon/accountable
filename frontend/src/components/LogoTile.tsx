import { cn } from '../lib/cn'

/** A placeholder for the logo: an italic A on a Midnight tile. Swap it when a logo exists. */
export function LogoTile({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'grid size-12 place-items-center rounded-card bg-midnight pb-[3px] font-serif text-[30px] leading-none text-ink-on-dark italic',
        className,
      )}
    >
      A
    </div>
  )
}

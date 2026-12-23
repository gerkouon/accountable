import { X } from 'lucide-react'
import { Toast } from 'radix-ui'
import { toast, useToasts } from '../lib/toast'
import { cn } from '../lib/cn'

/** Toasts, bottom right: Midnight with Sea Mist text. Success ones go after 4 seconds, errors stay. */
export function Toaster() {
  const items = useToasts()
  return (
    <Toast.Provider swipeDirection="right" duration={4000} label="Notifications">
      {items.map((item) => (
        <Toast.Root
          key={item.id}
          type={item.kind === 'error' ? 'foreground' : 'background'}
          duration={item.kind === 'error' ? Infinity : 4000}
          onOpenChange={(open) => {
            if (!open) toast.dismiss(item.id)
          }}
          className={cn(
            'flex max-w-[440px] items-start gap-3 rounded-xl bg-midnight px-4 py-3 text-[13px] leading-[18px] font-medium text-ink-on-dark shadow-lift',
            'animate-[toast-in_0.18s_ease-out]',
          )}
        >
          {item.kind === 'error' ? (
            <span aria-hidden="true" className="mt-1 size-2.5 flex-none rounded-full bg-highlight" />
          ) : null}
          <Toast.Description className="min-w-0 flex-1">{item.message}</Toast.Description>
          {item.kind === 'error' ? (
            <Toast.Close
              aria-label="Close"
              className="-mr-1 grid size-5 flex-none place-items-center rounded text-ink-on-dark hover:text-white"
            >
              <X size={16} aria-hidden="true" />
            </Toast.Close>
          ) : null}
        </Toast.Root>
      ))}
      <Toast.Viewport className="fixed right-[calc(1.5rem+var(--aside))] bottom-6 z-80 m-0 flex list-none flex-col items-end gap-2 p-0 outline-none" />
    </Toast.Provider>
  )
}

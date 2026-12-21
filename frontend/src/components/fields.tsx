import { ChevronDown } from 'lucide-react'
import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { cn } from '../lib/cn'

/** Inputs have an outline on all four sides, because the field has to be visible (spec 2.6, QUA-3). */
const controlClass =
  'w-full rounded-input border border-outline bg-panel px-3 text-[14px] leading-5 text-ink placeholder:text-muted disabled:bg-page disabled:text-muted aria-[invalid=true]:border-alert'

type FieldFrameProps = {
  id: string
  label: string
  required?: boolean
  error?: string
  hint?: ReactNode
  className?: string
  children: ReactNode
}

function FieldFrame({ id, label, required, error, hint, className, children }: FieldFrameProps) {
  return (
    // content-start: when a neighbour in the same row shows an error and the row grows, the extra space goes below the field.
    <div className={cn('grid content-start gap-1.5', className)}>
      <label htmlFor={id} className="text-[14px] leading-5 font-medium">
        {label}
        {required ? (
          <span aria-hidden="true" className="text-muted">
            {' '}
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${id}-hint`} className="type-caption text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-[12px] leading-4 font-medium text-alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function describedBy(id: string, error?: string, hint?: ReactNode) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined
}

type CommonProps = { label: string; error?: string; hint?: ReactNode; required?: boolean }

export function TextField({
  label,
  error,
  hint,
  required,
  className,
  id,
  ...rest
}: CommonProps & InputHTMLAttributes<HTMLInputElement>) {
  const generated = useId()
  const fieldId = id ?? generated
  return (
    <FieldFrame id={fieldId} label={label} required={required} error={error} hint={hint} className={className}>
      <input
        id={fieldId}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, error, hint)}
        className={cn(controlClass, 'h-10')}
        {...rest}
      />
    </FieldFrame>
  )
}

/** A date. The browser's own date control is used, so it shows the date in the viewer's locale. */
export function DateField(props: CommonProps & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return <TextField type="date" {...props} />
}

export function TextArea({
  label,
  error,
  hint,
  required,
  className,
  id,
  rows = 4,
  ...rest
}: CommonProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const generated = useId()
  const fieldId = id ?? generated
  return (
    <FieldFrame id={fieldId} label={label} required={required} error={error} hint={hint} className={className}>
      <textarea
        id={fieldId}
        rows={rows}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, error, hint)}
        className={cn(controlClass, 'resize-y py-2')}
        {...rest}
      />
    </FieldFrame>
  )
}

/** A native select, styled to the brand. Reliable, accessible and simple to test (spec 2.5). */
export function SelectField({
  label,
  error,
  hint,
  required,
  className,
  id,
  children,
  ...rest
}: CommonProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const generated = useId()
  const fieldId = id ?? generated
  return (
    <FieldFrame id={fieldId} label={label} required={required} error={error} hint={hint} className={className}>
      <div className="relative">
        <select
          id={fieldId}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(fieldId, error, hint)}
          className={cn(controlClass, 'h-10 appearance-none pr-9')}
          {...rest}
        >
          {children}
        </select>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
        />
      </div>
    </FieldFrame>
  )
}

import { MinusIcon, PlusIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function QuantityStepper({ id, value, fallback, min, max, onChange, disabled, invalid, describedBy }: {
  id: string
  value: string
  fallback: number
  min: number
  max: number
  onChange: (value: string) => void
  disabled: boolean
  invalid: boolean
  describedBy?: string
}) {
  const parsed = /^\d+$/.test(value) ? Number(value) : NaN
  const current = Number.isSafeInteger(parsed) ? parsed : fallback
  const step = (delta: number) => onChange(String(Math.min(max, Math.max(min, current + delta))))
  return (
    <div className="flex items-center justify-center gap-3">
      <Button variant="secondary" size="icon-lg" className="size-11 rounded-full motion-safe:active:scale-95"
        type="button" aria-label="Disminuir extras" aria-controls={id} disabled={disabled || current <= min} onClick={() => step(-1)}>
        <MinusIcon aria-hidden="true" />
      </Button>
      <Input id={id} type="text" inputMode="numeric" autoComplete="off" value={value}
        role="spinbutton" aria-valuemin={min} aria-valuemax={max} aria-valuenow={!invalid && value !== '' ? current : undefined}
        aria-invalid={invalid} aria-describedby={describedBy} disabled={disabled}
        className="h-12 w-20 rounded-md border-0 bg-transparent px-1 text-center text-3xl font-semibold tabular-nums shadow-none focus-visible:ring-2 aria-invalid:ring-0 disabled:bg-transparent md:text-3xl dark:bg-transparent dark:aria-invalid:ring-0 dark:disabled:bg-transparent"
        onChange={(event) => onChange(event.target.value)}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
          event.preventDefault()
          step(event.key === 'ArrowUp' ? 1 : -1)
        }} />
      <Button variant="secondary" size="icon-lg" className="size-11 rounded-full motion-safe:active:scale-95"
        type="button" aria-label="Aumentar extras" aria-controls={id} disabled={disabled || current >= max} onClick={() => step(1)}>
        <PlusIcon aria-hidden="true" />
      </Button>
    </div>
  )
}

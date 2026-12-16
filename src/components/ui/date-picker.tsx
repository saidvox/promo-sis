import { useState } from "react"
import { format } from "date-fns"
import { es } from "date-fns/locale/es"
import { CalendarIcon, XIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

interface DatePickerProps {
  date?: string
  onChange: (date: string) => void
  disabled?: boolean
  className?: string
  placeholder?: string
  allowClear?: boolean
  id?: string
  maxDate?: string
  displayFormat?: string
  closeOnSelect?: boolean
}

export function DatePicker({
  date,
  onChange,
  disabled,
  className,
  placeholder = "Selecciona una fecha",
  allowClear = true,
  id,
  maxDate,
  displayFormat = "PPP",
  closeOnSelect = false,
}: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const selectedDate = date ? new Date(date + 'T12:00:00') : undefined
  const lastDate = maxDate ? new Date(maxDate + 'T12:00:00') : undefined

  return (
    <div className="relative w-full group">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="outline"
              className={cn(
                "w-full justify-start text-left font-normal hover:bg-muted/50",
                !date && "text-muted-foreground",
                allowClear && date && !disabled && "pr-11",
                className
              )}
              disabled={disabled}
              id={id}
            >
              <CalendarIcon data-icon="inline-start" className="text-muted-foreground" aria-hidden="true" />
              <span className="truncate">
                {date ? (
                  format(selectedDate!, displayFormat, { locale: es })
                ) : (
                  <span>{placeholder}</span>
                )}
              </span>
            </Button>
          }
        />
        <PopoverContent aria-label="Calendario" className="w-auto max-w-[calc(100vw-1rem)] rounded-xl border p-0 shadow-lg motion-reduce:animate-none" align="start">
          <Calendar
            mode="single"
            selected={selectedDate}
            defaultMonth={selectedDate ?? lastDate}
            disabled={lastDate ? { after: lastDate } : undefined}
            endMonth={lastDate}
            onSelect={(d) => {
              if (d) {
                onChange(format(d, "yyyy-MM-dd"))
                if (closeOnSelect) setOpen(false)
              }
            }}
            initialFocus
            locale={es}
            className="rounded-xl [--cell-size:clamp(2rem,10vw,2.5rem)]"
          />
        </PopoverContent>
      </Popover>
      
      {allowClear && date && !disabled && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute top-1/2 right-0.5 h-full min-h-8 w-10 -translate-y-1/2 hover:bg-muted"
          aria-label="Quitar fecha"
          onClick={(e) => {
            e.stopPropagation()
            onChange("")
          }}
        >
          <XIcon className="text-muted-foreground" />
        </Button>
      )}
    </div>
  )
}

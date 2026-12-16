import { useEffect, useId, useRef, useState } from 'react'
import { ImageUpIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { formatVoucherSize, validateMesaVoucher, VOUCHER_MAX_BYTES, VOUCHER_TYPES } from '@/features/mesas/api/mesa-vouchers'

async function compressVoucher(file: File) {
  const image = await createImageBitmap(file)
  try {
    const ratio = Math.min(1, 2000 / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * ratio))
    canvas.height = Math.max(1, Math.round(image.height * ratio))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No se pudo preparar la imagen.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.9, 0.75]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
      if (blob && blob.size <= VOUCHER_MAX_BYTES) {
        return new File([blob], file.name.replace(/\.[^.]*$/, '').slice(0, 195) + '.jpg', { type: blob.type })
      }
    }
    throw new Error('La imagen comprimida aún supera los 5 MB.')
  } finally {
    image.close()
  }
}

export function PaymentVoucherField({ disabled, onChange }: { disabled: boolean; onChange: (file: File | null, blocked: boolean) => void }) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [compressing, setCompressing] = useState(false)
  const [dragging, setDragging] = useState(false)
  const locked = disabled || compressing
  const canCompress = file && VOUCHER_TYPES.split(',').includes(file.type) && file.size > VOUCHER_MAX_BYTES
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const selectFile = (next: File | null, selectionError?: string) => {
    const issue = selectionError ?? (next ? validateMesaVoucher(next) : null)
    if (input.current) input.current.value = ''
    setFile(next)
    setError(issue)
    setPreview(next && !issue ? URL.createObjectURL(next) : null)
    onChange(issue ? null : next, Boolean(issue))
  }

  const activeDrag = dragging && !locked
  const visibleError = activeDrag ? null : error
  const description = `${id}-${visibleError ? 'error' : 'description'}${file && preview ? ` ${id}-file` : ''}`
  return <Field>
    <FieldLabel htmlFor={id}>Imagen del comprobante (opcional)</FieldLabel>
    <Input id={id} ref={input} type="file" className="sr-only" tabIndex={-1} accept={VOUCHER_TYPES} disabled={locked} aria-invalid={Boolean(visibleError)}
      aria-describedby={description} onChange={(event) => selectFile(event.currentTarget.files?.[0] ?? null)} />
    <div data-voucher-dropzone
      onDragEnter={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        if (locked) return
        dragDepth.current++
        setDragging(true)
      }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        event.dataTransfer.dropEffect = locked ? 'none' : 'copy'
      }}
      onDragLeave={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        dragDepth.current = Math.max(0, dragDepth.current - 1)
        if (!dragDepth.current) setDragging(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        dragDepth.current = 0
        setDragging(false)
        if (locked || !event.dataTransfer.files.length) return
        if (event.dataTransfer.files.length > 1) {
          selectFile(null, 'Suelta una sola imagen para el comprobante.')
          return
        }
        selectFile(event.dataTransfer.files[0])
      }}>
      <Button type="button" variant="outline" className="h-auto min-h-20 w-full justify-start gap-3 whitespace-normal border-dashed px-3 py-3 text-left text-foreground data-[dragging=true]:border-solid data-[dragging=true]:border-event-transfer data-[dragging=true]:bg-event-transfer/10 data-[dragging=true]:text-event-transfer motion-reduce:transition-none"
        data-dragging={activeDrag || undefined} disabled={locked} onClick={() => input.current?.click()}
        aria-label={file ? 'Cambiar imagen del comprobante' : 'Adjuntar imagen del comprobante'} aria-describedby={description}>
        {preview && !activeDrag ? <img className="size-12 shrink-0 rounded-md bg-muted object-contain" src={preview} alt="Vista previa del comprobante" draggable={false} /> :
          <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><ImageUpIcon aria-hidden="true" /></span>}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="break-words">{activeDrag ? 'Suelta la imagen aquí' : file && preview ? file.name : 'Deja caer tu imagen aquí'}</span>
          <span className="text-xs font-normal text-muted-foreground">{file && preview && !activeDrag ? `${formatVoucherSize(file.size)} · Cambiar imagen` : 'o elige un archivo'}</span>
        </span>
      </Button>
    </div>
    {visibleError ? <FieldError id={id + '-error'}>{visibleError}</FieldError> : <FieldDescription id={id + '-description'}>JPG, PNG o WebP de hasta 5 MB.</FieldDescription>}
    {file && preview && <span id={id + '-file'} className="sr-only" role="status">{file.name} · {formatVoucherSize(file.size)}</span>}
    {(file || error) && <div className="flex flex-wrap gap-2">
      {canCompress && <Button type="button" size="sm" variant="outline" className="min-h-11 md:min-h-8" disabled={locked} onClick={async () => {
        if (locked) return
        setCompressing(true)
        try {
          selectFile(await compressVoucher(file))
        } catch {
          setError('No se pudo reducir la imagen a 5 MB. Selecciona un comprobante más pequeño.')
        } finally {
          setCompressing(false)
        }
      }}>{compressing ? 'Comprimiendo…' : 'Comprimir imagen'}</Button>}
      <Button type="button" size="sm" variant="ghost" className="min-h-11 md:min-h-8" disabled={locked} onClick={() => selectFile(null)}>Quitar comprobante</Button>
    </div>}
  </Field>
}

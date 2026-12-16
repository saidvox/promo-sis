import { useRef, useState } from 'react'
import { PlusIcon, Loader2Icon, CheckIcon, ChevronsUpDownIcon } from 'lucide-react'
import { useSWRConfig } from 'swr'
import { supabase } from '@/lib/supabase/client'
import { getErrorMessage } from '@/lib/error-utils'
import { useStudents, type Perfil } from '@/features/students/api/use-students'
import { useInscripciones } from '../api/use-inscripciones'
import { getRoleColor } from '@/features/students/utils/get-role-color'

import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import {
  removeInscriptionVoucher,
  uploadInscriptionVoucher,
} from '../utils/inscription-vouchers'
import { recordAuditEvent } from '@/features/audit/api/audit-events'
import { toAuditJson } from '@/features/audit/utils/audit-format'
import { PaymentVoucherField } from './payment-voucher-field'

function renderStudentSelectionLabel(isLoading: boolean, selectedStudent?: Perfil) {
  if (isLoading) {
    return (
      <span className="flex items-center text-muted-foreground">
        <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
        Cargando...
      </span>
    )
  }

  if (selectedStudent) {
    return <span className="truncate">{selectedStudent.nombre_completo}</span>
  }

  return <span className="text-muted-foreground">Escribe un nombre o DNI...</span>
}

export function CreateInscripcionDialog({ className }: { readonly className?: string }) {
  const [open, setOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitting = useRef(false)
  const { mutate } = useSWRConfig()

  const { data: studentsGroup, isLoading: studentsLoading } = useStudents()
  const { data: inscripciones, isLoading: inscripcionesLoading } = useInscripciones()

  const [openCombobox, setOpenCombobox] = useState(false)
  const [perfilId, setPerfilId] = useState('')
  const [metodoPago, setMetodoPago] = useState('Efectivo')
  const [voucherFile, setVoucherFile] = useState<File | null>(null)
  const [voucherBlocked, setVoucherBlocked] = useState(false)

  const resetForm = () => {
    setPerfilId('')
    setMetodoPago('Efectivo')
    setVoucherFile(null)
    setVoucherBlocked(false)
  }

  const enrolledIds = new Set(inscripciones?.map((inscripcion) => inscripcion.perfil_id) ?? [])
  const allStudents: Perfil[] = studentsGroup?.all ?? []
  const availableStudents = allStudents.filter((student) => student.activo && !enrolledIds.has(student.id))
  const selectedStudent = availableStudents.find((student) => student.id === perfilId)

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting.current || voucherBlocked) return

    if (!perfilId || !selectedStudent) {
      toast.error('Debes seleccionar un estudiante')
      return
    }

    submitting.current = true
    setIsSubmitting(true)
    try {
      const inscripcionId = crypto.randomUUID()
      const voucherPath = voucherFile ? await uploadInscriptionVoucher(perfilId, inscripcionId, voucherFile) : null

      const payload = {
        id: inscripcionId,
        perfil_id: perfilId,
        monto: 100.0,
        metodo_pago: metodoPago,
        url_voucher: voucherPath,
      }
      const { error } = await supabase
        .from('inscripciones')
        .insert(payload)

      if (error) {
        // A transport failure can arrive after the row has committed.
        if (/^[0-9A-Z]{5}$/.test(error.code)) await removeInscriptionVoucher(voucherPath)
        throw error
      }
      await recordAuditEvent({
        action: 'inscription.created',
        entityType: 'inscripcion',
        entityId: inscripcionId,
        summary: `Registro inscripcion de ${selectedStudent?.nombre_completo ?? 'estudiante'} por S/ 100.00`,
        metadata: {
          perfil_id: perfilId,
          perfil_nombre: selectedStudent?.nombre_completo ?? null,
          metodo_pago: metodoPago,
          voucher: Boolean(voucherPath),
        },
        afterData: toAuditJson(payload),
      }).catch((auditError) => console.error('Audit log write failed:', auditError))

      toast.success('Inscripción registrada correctamente', {
        description: 'El alumno ha sido desbloqueado en la Sabana de Pagos.',
      })

      mutate('api/inscripciones')
      mutate('api/payments-matrix')
      mutate('api/students')
      mutate('api/dashboard-stats')
      mutate('api/expenses')

      setOpen(false)
    } catch (error: unknown) {
      console.error('Error insertando inscripción:', error)
      toast.error('Error al registrar inscripción.', {
        description: getErrorMessage(error, 'No se pudo registrar la inscripción.'),
      })
    } finally {
      submitting.current = false
      setIsSubmitting(false)
    }
  }

  const isLoading = studentsLoading || inscripcionesLoading

  return (
    <Dialog open={open} onOpenChange={(nextOpen, event) => {
      if (submitting.current) { event.cancel(); return }
      setOpen(nextOpen)
    }} onOpenChangeComplete={(nextOpen) => { if (!nextOpen) resetForm() }}>
      <DialogTrigger
        render={
          <Button
            variant="default"
            className={cn(
              'min-h-11 md:min-h-9',
              className
            )}
          >
            <PlusIcon data-icon="inline-start" />
            <span>Registrar inscripción</span>
          </Button>
        }
      />

      <DialogContent className="custom-scrollbar max-h-[calc(100dvh-1.25rem)] overflow-y-auto motion-reduce:animate-none sm:max-w-[425px]" overlayClassName="bg-black/55 backdrop-blur-[2px] motion-reduce:animate-none">
        <form onSubmit={onSubmit}>
          <DialogHeader>
            <DialogTitle>Nueva Inscripción</DialogTitle>
            <DialogDescription>
              Registra la cuota de ingreso de un participante.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="perfil">Alumno (No Inscrito)</Label>
              <Popover open={openCombobox} onOpenChange={setOpenCombobox}>
                <PopoverTrigger
                  render={
                    <Button
                      variant="outline"
                      role="combobox"
                      id="perfil"
                      aria-expanded={openCombobox}
                      className="min-h-11 w-full justify-between font-normal md:min-h-9"
                      disabled={isLoading || isSubmitting}
                    >
                      {renderStudentSelectionLabel(isLoading, selectedStudent)}
                      <ChevronsUpDownIcon data-icon="inline-end" className="text-muted-foreground" />
                    </Button>
                  }
                />
                <PopoverContent className="w-(--anchor-width) max-w-[calc(100vw-1rem)] p-0 motion-reduce:animate-none" align="start">
                  <Command label="Buscar participante sin inscripción">
                    <CommandInput placeholder="Buscar por nombre o DNI..." />
                    <CommandList>
                      <CommandEmpty>No se encontraron alumnos pendientes.</CommandEmpty>
                      <CommandGroup>
                        {availableStudents.map((perfil) => (
                          <CommandItem
                            key={perfil.id}
                            value={`${perfil.nombre_completo} ${perfil.dni}`}
                            className="items-start gap-3 py-3"
                            onSelect={() => {
                              setPerfilId(perfil.id)
                              setOpenCombobox(false)
                            }}
                          >
                            <CheckIcon
                              className={cn(
                                'mt-1 h-4 w-4 shrink-0',
                                perfilId === perfil.id ? 'opacity-100' : 'opacity-0'
                              )}
                            />
                            <div className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-foreground">
                                {perfil.nombre_completo}
                              </span>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="text-xs text-muted-foreground">
                                  DNI: {perfil.dni}
                                </span>
                                {perfil.rol !== 'Alumno' && (
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      'h-5 border-transparent px-1.5 py-0 text-[10px] leading-none',
                                      getRoleColor(perfil.rol)
                                    )}
                                  >
                                    {perfil.rol}
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            <div className="mt-2 grid gap-2">
              <Label htmlFor="monto">Monto Obligatorio</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-medium text-muted-foreground">
                  S/
                </span>
                <Input
                  id="monto"
                  type="text"
                  value="100.00"
                  disabled
                  className="bg-muted pl-8 text-lg font-semibold text-muted-foreground"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                El precio de inscripción esta congelado por configuración.
              </p>
            </div>

            <div className="mt-2 grid gap-2">
              <Label htmlFor="metodo_pago">Tipo de Operación</Label>
              <Select
                value={metodoPago}
                onValueChange={(value) => value && setMetodoPago(value)}
                disabled={isSubmitting}
              >
                <SelectTrigger id="metodo_pago" className="min-h-11 w-full md:min-h-9">
                  <SelectValue placeholder="Selecciona el metodo" />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false} className="motion-reduce:animate-none">
                  <SelectGroup>
                    <SelectItem className="min-h-10 md:min-h-8" value="Efectivo">Billetes / Efectivo</SelectItem>
                    <SelectItem className="min-h-10 md:min-h-8" value="Transferencia">Transferencia bancaria</SelectItem>
                    <SelectItem className="min-h-10 md:min-h-8" value="Yape">Yape</SelectItem>
                    <SelectItem className="min-h-10 md:min-h-8" value="Plin">Plin</SelectItem>
                    <SelectItem className="min-h-10 md:min-h-8" value="Otro">Otro medio</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <PaymentVoucherField disabled={isSubmitting} onChange={(file, blocked) => {
              setVoucherFile(file)
              setVoucherBlocked(blocked)
            }} />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 md:min-h-9"
              onClick={() => { if (!submitting.current) setOpen(false) }}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button type="submit" className="min-h-11 md:min-h-9" disabled={isSubmitting || !perfilId || voucherBlocked}>
              {isSubmitting ? (
                <>
                  <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
                  Registrando...
                </>
              ) : (
                'Guardar inscripción'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

import { useMemo, useState } from 'react'
import { CrownIcon, EyeIcon, EyeOffIcon, RefreshCwIcon, RotateCcwIcon, SaveIcon, SearchIcon, ShieldCheckIcon, UserRoundIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { saveUserPermissions, useSystemUsers, type PermissionDraft, type SystemUsersData } from '@/features/permissions/api/use-system-users'
import { ACTION_COLUMNS, MODULES, actionLabel, permissionAllows, type ModuleDefinition } from '@/features/permissions/modules'
import type { PermissionAction, PermisoModulo, UsuarioSistema } from '@/types/permissions.types'

const ALL_ACTIONS: PermissionAction[] = ['ver', 'crear', 'editar', 'eliminar']

type Level = 'total' | 'ver' | 'parcial' | 'ninguno'

function draftFor(userId: string, rows: PermisoModulo[]): PermissionDraft {
  return Object.fromEntries(MODULES.map((module) => {
    const row = rows.find((item) => item.user_id === userId && item.modulo === module.key)
    return [module.key, {
      puede_ver: permissionAllows(row, 'ver'),
      puede_crear: permissionAllows(row, 'crear'),
      puede_editar: permissionAllows(row, 'editar'),
      puede_eliminar: permissionAllows(row, 'eliminar'),
    }]
  })) as PermissionDraft
}

function levelOf(module: ModuleDefinition, value: PermissionDraft[keyof PermissionDraft]): Level {
  if (!value.puede_ver) return 'ninguno'
  const granted = module.actions.filter((action) => value[ACTION_COLUMNS[action]]).length
  if (module.actions.length === 0 || granted === module.actions.length) return 'total'
  return granted === 0 ? 'ver' : 'parcial'
}

const LEVEL_STYLES: Record<Level, string> = {
  total: 'border-event-paid/30 bg-event-paid/10 text-event-paid',
  parcial: 'border-event-transfer/30 bg-event-transfer/10 text-event-transfer',
  ver: 'border-border bg-muted/40 text-muted-foreground',
  ninguno: 'border-destructive/30 bg-destructive/10 text-destructive line-through',
}

function levelText(module: ModuleDefinition, level: Level) {
  if (level === 'ninguno') return 'Sin acceso'
  if (level === 'ver') return 'Solo ver'
  if (level === 'parcial') return 'Parcial'
  if (module.actions.length === 0) return 'Ver'
  return module.key === 'mesas' ? 'Gestiona' : 'Total'
}

function displayName(user: UsuarioSistema) {
  return user.nombre_completo?.trim() || user.username || user.email
}

function formatLastLogin(value: string | null) {
  if (!value) return 'Nunca ingresó'
  return 'Último ingreso ' + new Date(value).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function PermissionsPage() {
  const { data, error, isLoading, mutate } = useSystemUsers()
  if (error) return (
    <div className="flex flex-col items-start gap-3 p-6" role="alert">
      <h1 className="text-lg font-semibold">No se pudo cargar la lista de usuarios</h1>
      <p className="text-sm text-muted-foreground">{error.message}</p>
      <Button variant="outline" onClick={() => { void mutate() }}><RefreshCwIcon data-icon="inline-start" />Reintentar</Button>
    </div>
  )
  if (isLoading || !data) return <div className="flex flex-col gap-4 p-6"><Skeleton className="h-16" /><Skeleton className="h-[60vh]" /></div>
  return <PermissionsWorkspace data={data} />
}

function PermissionsWorkspace({ data }: { data: SystemUsersData }) {
  const [search, setSearch] = useState('')
  const editable = data.users.filter((user) => !user.es_dueno)
  const [selectedId, setSelectedId] = useState<string | null>(editable[0]?.user_id ?? null)
  const drafts = useMemo(() => new Map(data.users.map((user) => [user.user_id, draftFor(user.user_id, data.permissions)])), [data])
  const query = search.trim().toLowerCase()
  const visible = data.users.filter((user) => !query || [user.nombre_completo, user.username, user.email, user.rol]
    .some((value) => value?.toLowerCase().includes(query)))
  const selected = data.users.find((user) => user.user_id === selectedId && !user.es_dueno)

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight"><ShieldCheckIcon className="size-5" />Permisos de usuarios</h1>
          <p className="text-sm text-muted-foreground">Decide qué puede ver y modificar cada persona con acceso al sistema. Solo tú ves esta sección.</p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          {(['total', 'parcial', 'ver', 'ninguno'] as Level[]).map((level) => (
            <span key={level} className={cn('rounded-md border px-2 py-0.5', LEVEL_STYLES[level])}>
              {level === 'total' ? 'Total' : level === 'parcial' ? 'Parcial' : level === 'ver' ? 'Solo ver' : 'Sin acceso'}
            </span>
          ))}
        </div>
      </header>

      <div className="grid min-h-0 gap-4 xl:grid-cols-[minmax(0,1fr)_28rem]">
        <Card className="min-w-0">
          <CardHeader className="gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Personas con acceso</CardTitle>
                <CardDescription>{data.users.length} cuentas registradas</CardDescription>
              </div>
              <div className="relative w-full sm:w-64">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar persona" className="pl-8" aria-label="Buscar persona" />
              </div>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Persona</TableHead>
                  {MODULES.map((module) => <TableHead key={module.key} className="text-center text-xs">{module.label}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((user) => {
                  const draft = drafts.get(user.user_id)!
                  const active = user.user_id === selected?.user_id
                  return (
                    <TableRow key={user.user_id} data-state={active ? 'selected' : undefined}
                      className={cn(!user.es_dueno && 'cursor-pointer')}
                      onClick={() => { if (!user.es_dueno) setSelectedId(user.user_id) }}>
                      <TableCell className="pl-6">
                        <button type="button" disabled={user.es_dueno} onClick={() => setSelectedId(user.user_id)}
                          className="flex min-w-48 flex-col items-start gap-0.5 text-left disabled:cursor-default"
                          aria-label={user.es_dueno ? displayName(user) + ', dueño del sistema' : 'Editar permisos de ' + displayName(user)}>
                          <span className="flex items-center gap-1.5 font-medium">
                            {user.es_dueno ? <CrownIcon className="size-3.5 text-amber-500" /> : <UserRoundIcon className="size-3.5 text-muted-foreground" />}
                            {displayName(user)}
                          </span>
                          <span className="text-xs text-muted-foreground">{user.email}</span>
                          <span className="text-[11px] text-muted-foreground">{user.rol ?? 'Sin rol'} · {formatLastLogin(user.ultimo_ingreso)}</span>
                        </button>
                      </TableCell>
                      {MODULES.map((module) => {
                        const level = user.es_dueno ? 'total' : levelOf(module, draft[module.key])
                        return (
                          <TableCell key={module.key} className="text-center">
                            <span className={cn('inline-block rounded-md border px-1.5 py-0.5 text-[11px] whitespace-nowrap', LEVEL_STYLES[level])}>
                              {user.es_dueno ? 'Dueño' : levelText(module, level)}
                            </span>
                          </TableCell>
                        )
                      })}
                    </TableRow>
                  )
                })}
                {visible.length === 0 && <TableRow><TableCell colSpan={MODULES.length + 1} className="py-8 text-center text-sm text-muted-foreground">Nadie coincide con la búsqueda.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {selected
          ? <PermissionEditor key={selected.user_id + '-' + data.permissions.length + '-' + latestChange(data.permissions, selected.user_id)} user={selected} initial={drafts.get(selected.user_id)!} />
          : <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Elige una persona de la lista para editar sus permisos.</CardContent></Card>}
      </div>
    </div>
  )
}

function latestChange(rows: PermisoModulo[], userId: string) {
  return rows.filter((row) => row.user_id === userId).map((row) => row.updated_at).sort().at(-1) ?? 'nuevo'
}

function PermissionEditor({ user, initial }: { user: UsuarioSistema; initial: PermissionDraft }) {
  const [draft, setDraft] = useState(initial)
  const [saving, setSaving] = useState(false)
  const changed = JSON.stringify(draft) !== JSON.stringify(initial)

  const toggle = (module: ModuleDefinition, action: PermissionAction, checked: boolean) => {
    setDraft((current) => {
      const next = { ...current[module.key], [ACTION_COLUMNS[action]]: checked }
      // Sin "ver" no se puede hacer nada más; cualquier acción implica poder ver.
      if (action === 'ver' && !checked) Object.assign(next, { puede_crear: false, puede_editar: false, puede_eliminar: false })
      if (action !== 'ver' && checked) next.puede_ver = true
      return { ...current, [module.key]: next }
    })
  }

  const applyPreset = (preset: 'total' | 'ver' | 'ninguno') => {
    setDraft(Object.fromEntries(MODULES.map((module) => [module.key, {
      puede_ver: preset !== 'ninguno',
      puede_crear: preset === 'total' && module.actions.includes('crear'),
      puede_editar: preset === 'total' && module.actions.includes('editar'),
      puede_eliminar: preset === 'total' && module.actions.includes('eliminar'),
    }])) as PermissionDraft)
  }

  const save = async () => {
    setSaving(true)
    try {
      await saveUserPermissions(user.user_id, draft)
      toast.success('Permisos de ' + displayName(user) + ' guardados')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudieron guardar los permisos.')
    } finally { setSaving(false) }
  }

  return (
    <Card className="h-fit xl:sticky xl:top-4">
      <CardHeader className="gap-1">
        <CardTitle>{displayName(user)}</CardTitle>
        <CardDescription>{user.email}{user.username ? ' · @' + user.username : ''}</CardDescription>
        <div className="flex flex-wrap gap-2 pt-2">
          <Button size="xs" variant="outline" disabled={saving} onClick={() => applyPreset('total')}><ShieldCheckIcon data-icon="inline-start" />Acceso total</Button>
          <Button size="xs" variant="outline" disabled={saving} onClick={() => applyPreset('ver')}><EyeIcon data-icon="inline-start" />Solo ver todo</Button>
          <Button size="xs" variant="outline" disabled={saving} onClick={() => applyPreset('ninguno')}><EyeOffIcon data-icon="inline-start" />Quitar todo</Button>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="overflow-hidden rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Módulo</TableHead>
                {ALL_ACTIONS.map((action) => <TableHead key={action} className="w-14 text-center text-xs">{actionLabel('students', action)}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {MODULES.map((module) => (
                <TableRow key={module.key}>
                  <TableCell className="py-2.5">
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">{module.label}</span>
                      <span className="text-[11px] leading-tight text-muted-foreground">{module.description}</span>
                    </div>
                  </TableCell>
                  {ALL_ACTIONS.map((action) => {
                    const applies = action === 'ver' || module.actions.includes(action)
                    const label = actionLabel(module.key, action)
                    return (
                      <TableCell key={action} className="text-center">
                        {applies ? (
                          <div className="flex flex-col items-center gap-0.5">
                            <Checkbox checked={draft[module.key][ACTION_COLUMNS[action]]} disabled={saving}
                              onCheckedChange={(checked) => toggle(module, action, checked === true)}
                              aria-label={label + ' en ' + module.label} />
                            {label !== actionLabel('students', action) && <span className="text-[10px] text-muted-foreground">{label}</span>}
                          </div>
                        ) : <span className="text-muted-foreground/50" aria-hidden>—</span>}
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className="text-xs text-muted-foreground">Sin “Ver” el módulo desaparece de su menú. Los cambios se aplican en su próxima recarga o en menos de un minuto.</p>
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" disabled={!changed || saving} onClick={() => setDraft(initial)}><RotateCcwIcon data-icon="inline-start" />Descartar</Button>
          <Button className="flex-1" disabled={!changed || saving} onClick={() => { void save() }}><SaveIcon data-icon="inline-start" />{saving ? 'Guardando…' : 'Guardar cambios'}</Button>
        </div>
      </CardContent>
    </Card>
  )
}

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Building2,
  Edit3,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Stethoscope,
  Utensils,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Cliente, Perfil, SegmentoCliente, TipoCliente } from '../types/database'

interface ClientesViewProps {
  perfil: Perfil
}

export function ClientesView({ perfil }: ClientesViewProps) {
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [tipoFilter, setTipoFilter] = useState<'todos' | TipoCliente>('todos')
  const [editingCliente, setEditingCliente] = useState<Cliente | null>(null)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    let mounted = true
    async function loadClientes() {
      setLoading(true)
      setError(null)
      const { data, error: err } = await supabase
        .from('clientes')
        .select(
          'id, tipo_cliente, nombre, especialidad_o_giro, segmento, direccion, telefono, correo, lat, lng, representante_id, zona'
        )
        .eq('representante_id', perfil.id)
        .order('nombre')
        .limit(500)

      if (!mounted) return
      if (err) {
        setError(err.message)
      } else {
        setClientes((data ?? []) as Cliente[])
      }
      setLoading(false)
    }

    void loadClientes()
    return () => {
      mounted = false
    }
  }, [perfil.id])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return clientes.filter((c) => {
      if (tipoFilter !== 'todos' && c.tipo_cliente !== tipoFilter) return false
      if (!q) return true
      return (
        c.nombre.toLowerCase().includes(q) ||
        c.especialidad_o_giro.toLowerCase().includes(q) ||
        (c.direccion ?? '').toLowerCase().includes(q)
      )
    })
  }, [clientes, query, tipoFilter])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh] gap-3 text-slate-600">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
        <span className="text-sm font-medium">Cargando directorio de clientes...</span>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900">
              Directorio de Clientes ({clientes.length})
            </h1>
            <p className="text-xs text-slate-500">
              Busca, edita o da de alta médicos, farmacias y nutriólogos en tu cartera.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Nuevo cliente
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre, especialidad o dirección..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(['todos', 'medico', 'farmacia', 'nutriologo'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTipoFilter(t)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  tipoFilter === t
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t === 'todos'
                  ? 'Todos'
                  : t === 'medico'
                  ? 'Médicos'
                  : t === 'farmacia'
                  ? 'Farmacias'
                  : 'Nutriólogos'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.slice(0, 60).map((c) => {
          const Icon =
            c.tipo_cliente === 'farmacia'
              ? Building2
              : c.tipo_cliente === 'nutriologo'
              ? Utensils
              : Stethoscope
          return (
            <div
              key={c.id}
              className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{c.nombre}</h3>
                      <span className="rounded-md bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                        Seg. {c.segmento}
                      </span>
                    </div>
                    <p className="text-xs text-emerald-700 font-medium">{c.especialidad_o_giro}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEditingCliente(c)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                  title="Editar cliente"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
              </div>

              {c.direccion && (
                <p className="text-xs text-slate-600 flex items-start gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span className="line-clamp-2">{c.direccion}</span>
                </p>
              )}

              <div className="flex items-center gap-3 text-xs text-slate-500 pt-2 border-t border-slate-100">
                {c.telefono && (
                  <a
                    href={`tel:${c.telefono.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1 hover:text-emerald-700"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span className="font-mono">{c.telefono}</span>
                  </a>
                )}
                {c.correo && (
                  <a
                    href={`mailto:${c.correo}`}
                    className="inline-flex items-center gap-1 truncate hover:text-emerald-700"
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{c.correo}</span>
                  </a>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {filtered.length > 60 && (
        <p className="text-center text-xs text-slate-500">
          Mostrando los primeros 60 de {filtered.length} resultados. Usa el buscador para filtrar.
        </p>
      )}

      {(creating || editingCliente) && (
        <ClienteFormModal
          perfil={perfil}
          cliente={editingCliente}
          onClose={() => {
            setCreating(false)
            setEditingCliente(null)
          }}
          onSaved={(saved, isNew) => {
            if (isNew) {
              setClientes((prev) => [saved, ...prev])
            } else {
              setClientes((prev) => prev.map((x) => (x.id === saved.id ? saved : x)))
            }
            setCreating(false)
            setEditingCliente(null)
          }}
        />
      )}
    </div>
  )
}

function ClienteFormModal({
  perfil,
  cliente,
  onClose,
  onSaved,
}: {
  perfil: Perfil
  cliente: Cliente | null
  onClose: () => void
  onSaved: (c: Cliente, isNew: boolean) => void
}) {
  const isNew = !cliente
  const [nombre, setNombre] = useState(cliente?.nombre ?? '')
  const [tipoCliente, setTipoCliente] = useState<TipoCliente>(cliente?.tipo_cliente ?? 'medico')
  const [especialidad, setEspecialidad] = useState(
    cliente?.especialidad_o_giro ?? 'Medicina General'
  )
  const [segmento, setSegmento] = useState<SegmentoCliente>(cliente?.segmento ?? 'B')
  const [telefono, setTelefono] = useState(cliente?.telefono ?? '')
  const [correo, setCorreo] = useState(cliente?.correo ?? '')
  const [direccion, setDireccion] = useState(cliente?.direccion ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)

    if (isNew) {
      const { data, error: err } = await supabase
        .from('clientes')
        .insert({
          tipo_cliente: tipoCliente,
          nombre: nombre.trim(),
          especialidad_o_giro: especialidad.trim(),
          segmento,
          telefono: telefono.trim() || null,
          correo: correo.trim() || null,
          direccion: direccion.trim() || null,
          lat: perfil.inicio_ruta_lat,
          lng: perfil.inicio_ruta_lng,
          representante_id: perfil.id,
          zona: perfil.zona,
        })
        .select()
        .single()

      setSaving(false)
      if (err || !data) {
        setError(err?.message ?? 'No se pudo crear el cliente.')
        return
      }
      onSaved(data as Cliente, true)
    } else {
      const { data, error: err } = await supabase
        .from('clientes')
        .update({
          nombre: nombre.trim(),
          especialidad_o_giro: especialidad.trim(),
          segmento,
          telefono: telefono.trim() || null,
          correo: correo.trim() || null,
          direccion: direccion.trim() || null,
        })
        .eq('id', cliente.id)
        .select()
        .single()

      setSaving(false)
      if (err || !data) {
        setError(err?.message ?? 'No se pudo actualizar el cliente.')
        return
      }
      onSaved(data as Cliente, false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-bold text-slate-900">
            {isNew ? 'Nuevo Cliente' : 'Editar Cliente'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          {error && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nombre</label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {isNew && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tipo</label>
                <select
                  value={tipoCliente}
                  onChange={(e) => setTipoCliente(e.target.value as TipoCliente)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                >
                  <option value="medico">Médico</option>
                  <option value="farmacia">Farmacia</option>
                  <option value="nutriologo">Nutriólogo</option>
                </select>
              </div>
            )}

            <div className={isNew ? '' : 'col-span-2'}>
              <label className="block text-xs font-medium text-slate-700 mb-1">Segmento</label>
              <select
                value={segmento}
                onChange={(e) => setSegmento(e.target.value as SegmentoCliente)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              >
                <option value="A">Segmento A</option>
                <option value="B">Segmento B</option>
                <option value="C">Segmento C</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Especialidad / Giro
            </label>
            <input
              type="text"
              required
              value={especialidad}
              onChange={(e) => setEspecialidad(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Teléfono</label>
              <input
                type="text"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Correo</label>
              <input
                type="email"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Dirección</label>
            <input
              type="text"
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

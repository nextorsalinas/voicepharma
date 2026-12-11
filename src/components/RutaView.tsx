import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Loader2,
  Mail,
  MapPin,
  Mic,
  Navigation,
  Phone,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { buildDailyRoute, formatDistance, haversineMeters, offsetCoordinates } from '../lib/geo'
import type { Cliente, Perfil, TipoCliente } from '../types/database'
import { RouteMap } from './RouteMap'

export interface ActiveCheckIn {
  cliente: Cliente
  latCheckin: number
  lngCheckin: number
  distanciaMetros: number | null
  coincideUbicacion: boolean
}

interface RutaViewProps {
  perfil: Perfil
  visitedTodayIds: Set<string>
  onStartVoiceCheckIn: (checkIn: ActiveCheckIn) => void
}

type FiltroTipo = 'todos' | TipoCliente

const FILTROS: { id: FiltroTipo; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'medico', label: 'Médicos' },
  { id: 'farmacia', label: 'Farmacias' },
  { id: 'nutriologo', label: 'Nutriólogos' },
]

export function RutaView({
  perfil,
  visitedTodayIds,
  onStartVoiceCheckIn,
}: RutaViewProps) {
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<FiltroTipo>('todos')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [checkInTarget, setCheckInTarget] = useState<Cliente | null>(null)

  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({})

  useEffect(() => {
    let mounted = true
    async function fetchClientes() {
      setLoading(true)
      setError(null)
      const { data, error: err } = await supabase
        .from('clientes')
        .select(
          'id, tipo_cliente, nombre, especialidad_o_giro, segmento, direccion, telefono, correo, lat, lng, representante_id, zona'
        )
        .eq('representante_id', perfil.id)
        .limit(500)

      if (!mounted) return
      if (err) {
        setError(err.message)
      } else {
        setClientes((data ?? []) as Cliente[])
      }
      setLoading(false)
    }

    void fetchClientes()
    return () => {
      mounted = false
    }
  }, [perfil.id])

  const dailyStops = useMemo(() => buildDailyRoute(clientes, perfil), [clientes, perfil])

  const nextStopId = useMemo(() => {
    const next = dailyStops.find((s) => !visitedTodayIds.has(s.id))
    return next?.id ?? null
  }, [dailyStops, visitedTodayIds])

  const filteredStops = useMemo(() => {
    if (filtro === 'todos') return dailyStops
    return dailyStops.filter((s) => s.tipo_cliente === filtro)
  }, [dailyStops, filtro])

  const handleSelectStopFromMap = useCallback((id: string) => {
    setFiltro('todos')
    setSelectedId(id)
    setTimeout(() => {
      cardRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 50)
  }, [])

  const startLat = perfil.inicio_ruta_lat ?? 19.4232
  const startLng = perfil.inicio_ruta_lng ?? -99.1631
  const startLabel = perfil.inicio_ruta_direccion ?? perfil.zona ?? 'Inicio de Ruta'

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh] gap-3 text-slate-600">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
        <p className="text-sm font-medium">Optimizando ruta de 12 paradas...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-4 sm:p-6">
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800">
          Error al cargar clientes: {error}
        </div>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 md:h-[calc(100vh-3.5rem)]">
      {/* Mapa: arriba en móvil (~42vh), derecha en escritorio (col-span-7) */}
      <div className="order-1 md:order-2 md:col-span-7 h-[42vh] min-h-[260px] md:h-full border-b md:border-b-0 md:border-l border-slate-200 bg-slate-100">
        <RouteMap
          startLat={startLat}
          startLng={startLng}
          startLabel={startLabel}
          stops={dailyStops}
          visitedIds={visitedTodayIds}
          nextStopId={nextStopId}
          selectedId={selectedId}
          onSelectStop={handleSelectStopFromMap}
        />
      </div>

      {/* Lista y filtros: abajo en móvil, izquierda en escritorio (col-span-5) */}
      <div className="order-2 md:order-1 md:col-span-5 flex flex-col md:h-full md:overflow-hidden bg-slate-50">
        {/* Cabecera de filtros */}
        <div className="p-3 sm:p-4 bg-white border-b border-slate-200 space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-sm sm:text-base font-bold text-slate-900">
                Ruta del Día ({dailyStops.length} paradas)
              </h1>
              <p className="text-[11px] text-slate-500 truncate">
                Desde: {startLabel} · {clientes.length} clientes en cartera
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2.5 py-0.5 tabular-nums">
              {dailyStops.filter((s) => visitedTodayIds.has(s.id)).length}/{dailyStops.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {FILTROS.map((f) => {
              const active = filtro === f.id
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFiltro(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Lista de tarjetas */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
          {filteredStops.map((stop) => {
            const stopNumber = dailyStops.findIndex((s) => s.id === stop.id) + 1
            const isVisited = visitedTodayIds.has(stop.id)
            const isNext = stop.id === nextStopId && !isVisited
            const isSelected = stop.id === selectedId

            const distFromStart =
              stop.lat != null && stop.lng != null
                ? haversineMeters(startLat, startLng, stop.lat, stop.lng)
                : null

            return (
              <div
                key={stop.id}
                ref={(el) => {
                  cardRefs.current[stop.id] = el
                }}
                onClick={() => setSelectedId(stop.id)}
                className={`rounded-2xl bg-white border p-3.5 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-emerald-600 ring-2 ring-emerald-500/20 shadow-sm'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`h-7 w-7 rounded-full text-xs font-mono font-bold flex items-center justify-center shrink-0 text-white ${
                        isVisited
                          ? 'bg-green-600'
                          : isNext
                          ? 'bg-emerald-600'
                          : 'bg-slate-500'
                      }`}
                    >
                      {stopNumber}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-sm font-bold text-slate-900 truncate">
                          {stop.nombre}
                        </h3>
                        <span
                          className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                            stop.segmento === 'A'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : stop.segmento === 'B'
                              ? 'bg-slate-100 text-slate-700 border border-slate-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          Seg. {stop.segmento}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-emerald-700">
                        {stop.especialidad_o_giro}
                      </p>
                    </div>
                  </div>

                  {isVisited ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-green-50 border border-green-200 px-2 py-0.5 text-[11px] font-semibold text-green-700 shrink-0">
                      <CheckCircle2 className="h-3 w-3" />
                      Visitado
                    </span>
                  ) : isNext ? (
                    <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 shrink-0">
                      Siguiente
                    </span>
                  ) : null}
                </div>

                {stop.direccion && (
                  <p className="mt-2 text-xs text-slate-600 flex items-start gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>{stop.direccion}</span>
                  </p>
                )}

                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    {stop.telefono && (
                      <a
                        href={`tel:${stop.telefono.replace(/\s+/g, '')}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 text-xs font-medium"
                        title={stop.telefono}
                      >
                        <Phone className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Llamar</span>
                      </a>
                    )}
                    {stop.correo && (
                      <a
                        href={`mailto:${stop.correo}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 text-xs font-medium"
                        title={stop.correo}
                      >
                        <Mail className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Correo</span>
                      </a>
                    )}
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums ml-1">
                      {formatDistance(distFromStart)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setCheckInTarget(stop)
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Check-in
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {checkInTarget && (
        <CheckInModal
          cliente={checkInTarget}
          onClose={() => setCheckInTarget(null)}
          onConfirm={(result) => {
            setCheckInTarget(null)
            onStartVoiceCheckIn(result)
          }}
        />
      )}
    </div>
  )
}

interface CheckInModalProps {
  cliente: Cliente
  onClose: () => void
  onConfirm: (result: ActiveCheckIn) => void
}

function CheckInModal({ cliente, onClose, onConfirm }: CheckInModalProps) {
  const [mode, setMode] = useState<'gps' | 'demo_in' | 'demo_out'>('gps')
  const [lat, setLat] = useState<number | null>(null)
  const [lng, setLng] = useState<number | null>(null)
  const [locating, setLocating] = useState(true)
  const [geoError, setGeoError] = useState<string | null>(null)

  const captureRealGps = useCallback(() => {
    setMode('gps')
    setGeoError(null)
    if (!navigator.geolocation) {
      setLocating(false)
      setGeoError('Geolocalización no disponible. Usa el selector de respaldo para demo.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)))
        setLng(Number(pos.coords.longitude.toFixed(6)))
        setLocating(false)
      },
      (err) => {
        setGeoError(`GPS no disponible (${err.message}). Puedes usar el respaldo demo.`)
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }, [])

  useEffect(() => {
    captureRealGps()
  }, [captureRealGps])

  function selectDemoOffset(preset: 'demo_in' | 'demo_out') {
    setMode(preset)
    setGeoError(null)
    setLocating(false)
    const baseLat = cliente.lat ?? 19.4232
    const baseLng = cliente.lng ?? -99.1631
    // ~30m vs ~450m
    const coords =
      preset === 'demo_in'
        ? offsetCoordinates(baseLat, baseLng, 22, 20)
        : offsetCoordinates(baseLat, baseLng, 320, 315)
    setLat(coords.lat)
    setLng(coords.lng)
  }

  const distancia =
    lat != null && lng != null && cliente.lat != null && cliente.lng != null
      ? haversineMeters(lat, lng, cliente.lat, cliente.lng)
      : null

  const dentroDeRango = distancia !== null && distancia <= 200

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 truncate">
              Check-in GPS · {cliente.nombre}
            </h3>
            <p className="text-xs text-slate-500">{cliente.especialidad_o_giro}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Selector GPS real vs Respaldo Demo */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">Origen de coordenadas</p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={captureRealGps}
                className={`rounded-xl border px-2.5 py-2 text-xs font-medium flex items-center justify-center gap-1 cursor-pointer ${
                  mode === 'gps'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" />
                GPS real
              </button>
              <button
                type="button"
                onClick={() => selectDemoOffset('demo_in')}
                className={`rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer ${
                  mode === 'demo_in'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                En sitio ~30m
              </button>
              <button
                type="button"
                onClick={() => selectDemoOffset('demo_out')}
                className={`rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer ${
                  mode === 'demo_out'
                    ? 'border-amber-500 bg-amber-50 text-amber-800'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Fuera ~450m
              </button>
            </div>
          </div>

          {locating ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center gap-2.5 text-xs text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              Obteniendo ubicación GPS actual...
            </div>
          ) : geoError ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
              {geoError}
            </div>
          ) : (
            <div
              className={`rounded-xl border p-3.5 flex items-start gap-2.5 ${
                dentroDeRango
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              {dentroDeRango ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
              )}
              <div className="text-xs space-y-0.5">
                <p className="font-semibold">
                  {dentroDeRango
                    ? `Geocerca verificada (${formatDistance(distancia)} <= 200 m)`
                    : `Advertencia: fuera de rango (${formatDistance(distancia)} > 200 m)`}
                </p>
                <p className="font-mono text-[11px] opacity-85">
                  Check-in: {lat}, {lng}
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={lat === null || lng === null}
              onClick={() => {
                if (lat === null || lng === null) return
                onConfirm({
                  cliente,
                  latCheckin: lat,
                  lngCheckin: lng,
                  distanciaMetros: distancia,
                  coincideUbicacion: dentroDeRango,
                })
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Mic className="h-4 w-4" />
              Abrir Voice-to-CRM
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

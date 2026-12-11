import { useEffect, useState } from 'react'
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  Loader2,
  Stethoscope,
  Target,
  Utensils,
} from 'lucide-react'
import { formatDistance } from '../lib/geo'
import { supabase } from '../lib/supabase'
import type { AvanceMetasRepresentante, Perfil } from '../types/database'
import { VisitDetailModal } from './VisitDetailModal'

interface MetasViewProps {
  perfil: Perfil
  visitasHoy: number
  refreshTick: number
  onNewVisit?: () => void
}

interface VisitaHoyRow {
  id: string
  fecha_checkin: string
  tipo_interaccion: string | null
  nivel_interes: string
  distancia_metros: number | null
  coincide_ubicacion: boolean | null
  resumen_ejecutivo: string | null
  clientes: { nombre: string; tipo_cliente: string } | { nombre: string; tipo_cliente: string }[] | null
}

function getLocalStartOfDayIso(): string {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString()
}

export function MetasView({ perfil, visitasHoy, refreshTick, onNewVisit }: MetasViewProps) {
  const [avance, setAvance] = useState<AvanceMetasRepresentante | null>(null)
  const [visitasRecientes, setVisitasRecientes] = useState<VisitaHoyRow[]>([])
  const [selectedVisit, setSelectedVisit] = useState<{ id: string; nombre: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    async function loadMetas() {
      setLoading(true)
      setError(null)
      const [{ data: metaData, error: metaErr }, { data: todayData, error: todayErr }] =
        await Promise.all([
          supabase
            .from('v_avance_metas_representante')
            .select(
              'usuario_id, nombre_completo, zona, dias_habiles_mes, meta_mes_medicos, meta_mes_farmacias, meta_mes_nutriologos, meta_mes_total, realizadas_medicos, realizadas_farmacias, realizadas_nutriologos'
            )
            .eq('usuario_id', perfil.id)
            .single(),
          supabase
            .from('visitas')
            .select(
              'id, fecha_checkin, tipo_interaccion, nivel_interes, distancia_metros, coincide_ubicacion, resumen_ejecutivo, clientes(nombre, tipo_cliente)'
            )
            .eq('usuario_id', perfil.id)
            .eq('estatus', 'realizada')
            .gte('fecha_checkin', getLocalStartOfDayIso())
            .order('fecha_checkin', { ascending: false }),
        ])

      if (!mounted) return
      if (metaErr) {
        setError(metaErr.message)
      } else {
        setAvance(metaData as AvanceMetasRepresentante)
      }

      if (!todayErr && todayData) {
        setVisitasRecientes(todayData as unknown as VisitaHoyRow[])
      }
      setLoading(false)
    }

    void loadMetas()
    return () => {
      mounted = false
    }
  }, [perfil.id, refreshTick])

  if (loading && !avance) {
    return (
      <div className="flex items-center justify-center h-[60vh] gap-3 text-slate-600">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
        <span className="text-sm font-medium">Cargando metas en vivo...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-4xl mx-auto rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800">
        Error al cargar metas: {error}
      </div>
    )
  }

  const metaDiariaTotal =
    perfil.meta_diaria_medicos + perfil.meta_diaria_farmacias + perfil.meta_diaria_nutriologos
  const pctHoy = metaDiariaTotal > 0 ? Math.min(100, Math.round((visitasHoy / metaDiariaTotal) * 100)) : 0

  const totalRealizadasMes = avance
    ? avance.realizadas_medicos + avance.realizadas_farmacias + avance.realizadas_nutriologos
    : 0
  const totalMetaMes = avance?.meta_mes_total ?? 0
  const pctMes = totalMetaMes > 0 ? Math.min(100, Math.round((totalRealizadasMes / totalMetaMes) * 100)) : 0

  const cards = [
    {
      label: 'Médicos',
      icon: Stethoscope,
      realizadas: avance?.realizadas_medicos ?? 0,
      meta: avance?.meta_mes_medicos ?? 0,
      diaria: perfil.meta_diaria_medicos,
    },
    {
      label: 'Farmacias',
      icon: Building2,
      realizadas: avance?.realizadas_farmacias ?? 0,
      meta: avance?.meta_mes_farmacias ?? 0,
      diaria: perfil.meta_diaria_farmacias,
    },
    {
      label: 'Nutriólogos',
      icon: Utensils,
      realizadas: avance?.realizadas_nutriologos ?? 0,
      meta: avance?.meta_mes_nutriologos ?? 0,
      diaria: perfil.meta_diaria_nutriologos,
    },
  ]

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Resumen del día + Total del mes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
                <CalendarDays className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Resumen de Hoy</h2>
                <p className="text-xs text-slate-500">Visitas realizadas en hora local</p>
              </div>
            </div>
            <span className="text-lg font-mono font-extrabold text-emerald-700 tabular-nums">
              {visitasHoy}/{metaDiariaTotal}
            </span>
          </div>

          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${pctHoy}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {pctHoy}% de la cuota diaria completada
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center">
                <Target className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Avance Mensual Total</h2>
                <p className="text-xs text-slate-500">
                  {avance?.dias_habiles_mes ?? perfil.dias_habiles_mes} días hábiles · {perfil.zona}
                </p>
              </div>
            </div>
            <span className="text-lg font-mono font-extrabold text-slate-900 tabular-nums">
              {totalRealizadasMes}/{totalMetaMes}
            </span>
          </div>

          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-slate-900 transition-all duration-300"
              style={{ width: `${pctMes}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {pctMes}% del objetivo mensual ({totalRealizadasMes} visitas acumuladas)
          </p>
        </div>
      </div>

      {/* Barras mensuales por segmento */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {cards.map((card) => {
          const Icon = card.icon
          const pct =
            card.meta > 0 ? Math.min(100, Math.round((card.realizadas / card.meta) * 100)) : 0
          return (
            <div
              key={card.label}
              className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Icon className="h-4 w-4 text-emerald-600" />
                  {card.label}
                </span>
                <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
                  Meta {card.diaria}/día
                </span>
              </div>

              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-mono font-extrabold text-slate-900 tabular-nums">
                  {card.realizadas}
                </span>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  de {card.meta} ({pct}%)
                </span>
              </div>

              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )
        })}
      </div>

      {/* Bitácora de hoy */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Visitas registradas hoy</h3>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {visitasRecientes.length} registros
          </span>
        </div>

        {visitasRecientes.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">
            Aún no registras visitas hoy. Haz Check-in en Ruta del Día o usa Voice-to-CRM.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {visitasRecientes.map((v) => {
              const clienteObj = Array.isArray(v.clientes) ? v.clientes[0] : v.clientes
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() =>
                    setSelectedVisit({ id: v.id, nombre: clienteObj?.nombre ?? 'Cliente' })
                  }
                  className="w-full text-left py-3 px-2 -mx-2 rounded-xl hover:bg-slate-50 flex items-start justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span className="truncate">{clienteObj?.nombre ?? 'Cliente'}</span>
                    </p>
                    {v.resumen_ejecutivo && (
                      <p className="text-xs text-slate-600 line-clamp-2">{v.resumen_ejecutivo}</p>
                    )}
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-mono font-semibold border ${
                        v.coincide_ubicacion
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                      }`}
                    >
                      {formatDistance(v.distancia_metros)}
                    </span>
                    <p className="text-[11px] font-mono text-slate-400">
                      {new Date(v.fecha_checkin).toLocaleTimeString('es-MX', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {selectedVisit && (
        <VisitDetailModal
          visitaId={selectedVisit.id}
          clienteNombre={selectedVisit.nombre}
          onClose={() => setSelectedVisit(null)}
          onNewVisit={onNewVisit}
        />
      )}
    </div>
  )
}

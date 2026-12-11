import { useEffect, useState } from 'react'
import { CheckCircle2, Loader2, MapPin, Mic, Package, X } from 'lucide-react'
import { formatDistance } from '../lib/geo'
import { supabase } from '../lib/supabase'

interface VisitDetailModalProps {
  visitaId: string
  clienteNombre: string
  onClose: () => void
  onNewVisit?: () => void
}

interface VisitaDetalleFull {
  id: string
  fecha_checkin: string
  tipo_interaccion: string | null
  nivel_interes: string
  distancia_metros: number | null
  coincide_ubicacion: boolean | null
  transcripcion_audio: string | null
  resumen_ejecutivo: string | null
  proximo_paso: string | null
}

interface ProductoDetalleRow {
  id: string
  se_promociono: boolean
  muestras_entregadas: number
  estatus_anaquel: string
  ubicacion_exhibicion: string | null
  sugerido_resurtido: number
  productos: { nombre: string; sku: string } | { nombre: string; sku: string }[] | null
}

export function VisitDetailModal({
  visitaId,
  clienteNombre,
  onClose,
  onNewVisit,
}: VisitDetailModalProps) {
  const [visita, setVisita] = useState<VisitaDetalleFull | null>(null)
  const [detalles, setDetalles] = useState<ProductoDetalleRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true
    async function load() {
      setLoading(true)
      const [{ data: vData }, { data: dData }] = await Promise.all([
        supabase
          .from('visitas')
          .select(
            'id, fecha_checkin, tipo_interaccion, nivel_interes, distancia_metros, coincide_ubicacion, transcripcion_audio, resumen_ejecutivo, proximo_paso'
          )
          .eq('id', visitaId)
          .single(),
        supabase
          .from('detalle_visita_productos')
          .select(
            'id, se_promociono, muestras_entregadas, estatus_anaquel, ubicacion_exhibicion, sugerido_resurtido, productos(nombre, sku)'
          )
          .eq('visita_id', visitaId),
      ])
      if (!mounted) return
      setVisita((vData ?? null) as VisitaDetalleFull | null)
      setDetalles((dData ?? []) as unknown as ProductoDetalleRow[])
      setLoading(false)
    }
    void load()
    return () => {
      mounted = false
    }
  }, [visitaId])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 truncate">{clienteNombre}</h3>
            <p className="text-xs text-slate-500">Detalle de visita</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-8 gap-2 text-xs text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
              Cargando detalle...
            </div>
          ) : visita ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-mono font-semibold border ${
                    visita.coincide_ubicacion
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  {formatDistance(visita.distancia_metros)}{' '}
                  {visita.coincide_ubicacion ? '(Verificada)' : '(Fuera de rango)'}
                </span>
                <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700">
                  Interés: {visita.nivel_interes}
                </span>
              </div>

              {visita.resumen_ejecutivo && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Resumen ejecutivo
                  </p>
                  <p className="text-xs sm:text-sm text-slate-800">{visita.resumen_ejecutivo}</p>
                </div>
              )}

              {visita.transcripcion_audio && (
                <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <Mic className="h-3.5 w-3.5 text-emerald-600" />
                    Transcripción
                  </p>
                  <p className="text-xs text-slate-600 italic">"{visita.transcripcion_audio}"</p>
                </div>
              )}

              {visita.proximo_paso && (
                <p className="text-xs text-slate-700 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>
                    <strong>Próximo paso:</strong> {visita.proximo_paso}
                  </span>
                </p>
              )}

              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Package className="h-4 w-4 text-emerald-600" />
                  Productos ({detalles.length})
                </p>
                {detalles.length === 0 ? (
                  <p className="text-xs text-slate-500">Sin productos asociados.</p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {detalles.map((d) => {
                      const prod = Array.isArray(d.productos) ? d.productos[0] : d.productos
                      return (
                        <div
                          key={d.id}
                          className="p-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-900">
                              {prod?.nombre ?? 'Producto'}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Anaquel: {d.estatus_anaquel}
                              {d.sugerido_resurtido > 0
                                ? ` · Resurtir ${d.sugerido_resurtido}`
                                : ''}
                            </p>
                          </div>
                          <span className="font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                            {d.muestras_entregadas} muestras
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs text-amber-700">No se encontró la visita.</p>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-end gap-2">
          {onNewVisit && (
            <button
              type="button"
              onClick={() => {
                onClose()
                onNewVisit()
              }}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Registrar otra visita
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}

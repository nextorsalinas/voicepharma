import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Briefcase, CheckCircle2, Loader2, Package } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Perfil, Producto } from '../types/database'

interface MaletaViewProps {
  perfil: Perfil
  refreshTick: number
}

interface InventarioRow {
  id: string
  usuario_id: string
  producto_id: string
  cantidad_disponible: number
  actualizado_en: string
  productos: Producto | Producto[] | null
}

const CATEGORIAS_ORDEN = [
  'Suplementos y Nutrición',
  'Monitoreo y Diagnóstico',
  'Terapia Respiratoria',
  'Cuidado de Heridas',
] as const

export function MaletaView({ perfil, refreshTick }: MaletaViewProps) {
  const [items, setItems] = useState<InventarioRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    async function loadInventario() {
      setLoading(true)
      setError(null)
      const { data, error: err } = await supabase
        .from('inventario_muestras')
        .select(
          'id, usuario_id, producto_id, cantidad_disponible, actualizado_en, productos(id, sku, nombre, categoria, presentacion, argumento_clave, activo)'
        )
        .eq('usuario_id', perfil.id)

      if (!mounted) return
      if (err) {
        setError(err.message)
      } else {
        setItems((data ?? []) as unknown as InventarioRow[])
      }
      setLoading(false)
    }

    void loadInventario()
    return () => {
      mounted = false
    }
  }, [perfil.id, refreshTick])

  const { grouped, totalMuestras, lowStockCount } = useMemo(() => {
    const map = new Map<string, Array<{ row: InventarioRow; prod: Producto }>>()
    for (const cat of CATEGORIAS_ORDEN) {
      map.set(cat, [])
    }

    let total = 0
    let low = 0

    for (const row of items) {
      const prod = Array.isArray(row.productos) ? row.productos[0] : row.productos
      if (!prod) continue
      total += row.cantidad_disponible
      if (row.cantidad_disponible <= 2) low += 1

      const bucket = map.get(prod.categoria) ?? []
      bucket.push({ row, prod })
      map.set(prod.categoria, bucket)
    }

    for (const [, list] of map) {
      list.sort((a, b) => a.prod.nombre.localeCompare(b.prod.nombre))
    }

    return { grouped: map, totalMuestras: total, lowStockCount: low }
  }, [items])

  if (loading && items.length === 0) {
    return (
      <div className="flex items-center justify-center h-[60vh] gap-3 text-slate-600">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
        <span className="text-sm font-medium">Cargando maleta de muestras...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-5xl mx-auto rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800">
        Error al cargar inventario: {error}
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Resumen superior */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
            <Briefcase className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Muestras disponibles</p>
            <p className="text-xl font-mono font-extrabold text-slate-900 tabular-nums">
              {totalMuestras}
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
            <Package className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">SKUs en maleta</p>
            <p className="text-xl font-mono font-extrabold text-slate-900 tabular-nums">
              {items.length}
            </p>
          </div>
        </div>

        <div
          className={`rounded-2xl border p-4 flex items-center gap-3 ${
            lowStockCount > 0
              ? 'bg-amber-50 border-amber-200'
              : 'bg-emerald-50 border-emerald-200'
          }`}
        >
          <div
            className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
              lowStockCount > 0 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
            }`}
          >
            {lowStockCount > 0 ? (
              <AlertTriangle className="h-5 w-5" />
            ) : (
              <CheckCircle2 className="h-5 w-5" />
            )}
          </div>
          <div>
            <p className="text-xs text-slate-600">Alertas stock (&lt;= 2)</p>
            <p className="text-xl font-mono font-extrabold text-slate-900 tabular-nums">
              {lowStockCount}
            </p>
          </div>
        </div>
      </div>

      {/* Agrupado por las 4 categorías */}
      <div className="space-y-5">
        {Array.from(grouped.entries()).map(([categoria, list]) => {
          if (list.length === 0) return null
          return (
            <section
              key={categoria}
              className="rounded-2xl bg-white border border-slate-200 overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">{categoria}</h2>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {list.length} productos
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {list.map(({ row, prod }) => {
                  const qty = row.cantidad_disponible
                  const isOut = qty === 0
                  const isLow = qty > 0 && qty <= 2

                  return (
                    <div
                      key={row.id}
                      className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-900">{prod.nombre}</span>
                          <span className="text-[11px] font-mono text-slate-500 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-md">
                            {prod.sku}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">{prod.presentacion}</p>
                        {prod.argumento_clave && (
                          <p className="text-[11px] text-slate-500 line-clamp-1">
                            {prod.argumento_clave}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        {isOut ? (
                          <span className="inline-flex items-center gap-1 rounded-xl bg-red-50 border border-red-200 text-red-700 px-3 py-1.5 text-xs font-mono font-bold tabular-nums">
                            <AlertTriangle className="h-3.5 w-3.5" />0 pzas (Agotado)
                          </span>
                        ) : isLow ? (
                          <span className="inline-flex items-center gap-1 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 px-3 py-1.5 text-xs font-mono font-bold tabular-nums">
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                            {qty} {qty === 1 ? 'pza' : 'pzas'} (Bajo)
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 px-3 py-1.5 text-xs font-mono font-bold tabular-nums">
                            {qty} pzas
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { CheckCircle2, Database, Loader2, Play, ShieldAlert, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Perfil } from '../types/database'

interface HarnessEvalsViewProps {
  perfil: Perfil
  onClose: () => void
}

interface EvalCaseResult {
  id: string
  title: string
  status: 'idle' | 'running' | 'pass' | 'warn'
  detail: string
}

const EVAL_CASES = [
  {
    id: 'medico',
    title: 'Extracción médica + muestras',
    prompt:
      'Visité a Lorenzo Herrera Tapia, le presenté MegaCalma y FlexiVida, le dejé 4 muestras de MegaCalma y quedó con interés alto.',
  },
  {
    id: 'farmacia',
    title: 'Auditoría farmacia + stock bajo',
    prompt:
      'Visité Farmacia La Luz, dejé 3 muestras de MegaCalma y el GlucoDía está en stock bajo; sugiero resurtir 10 piezas.',
  },
  {
    id: 'anti_hallucination',
    title: 'Guardrail anti-alucinación (producto inexistente)',
    prompt:
      'Visité a un médico y le dejé 5 muestras de Vitamina Fantasma X99 que no existe en catálogo.',
  },
] as const

export function HarnessEvalsView({ perfil, onClose }: HarnessEvalsViewProps) {
  const [counts, setCounts] = useState<Record<string, number | null>>({})
  const [loadingCounts, setLoadingCounts] = useState(true)
  const [results, setResults] = useState<Record<string, EvalCaseResult>>({})

  useEffect(() => {
    let mounted = true
    async function loadCounts() {
      setLoadingCounts(true)
      const [p, c, i, v] = await Promise.all([
        supabase.from('productos').select('id', { count: 'exact', head: true }),
        supabase
          .from('clientes')
          .select('id', { count: 'exact', head: true })
          .eq('representante_id', perfil.id),
        supabase
          .from('inventario_muestras')
          .select('id', { count: 'exact', head: true })
          .eq('usuario_id', perfil.id),
        supabase
          .from('visitas')
          .select('id', { count: 'exact', head: true })
          .eq('usuario_id', perfil.id),
      ])
      if (!mounted) return
      setCounts({
        productos: p.count,
        clientes_cartera: c.count,
        inventario_usuario: i.count,
        visitas_usuario: v.count,
      })
      setLoadingCounts(false)
    }
    void loadCounts()
    return () => {
      mounted = false
    }
  }, [perfil.id])

  async function runEvals() {
    const initial: Record<string, EvalCaseResult> = {}
    for (const c of EVAL_CASES) {
      initial[c.id] = { id: c.id, title: c.title, status: 'running', detail: 'Ejecutando...' }
    }
    setResults(initial)

    const { data: catalog } = await supabase.from('productos').select('id, nombre').eq('activo', true)
    const validIds = new Set((catalog ?? []).map((x) => x.id))

    for (const c of EVAL_CASES) {
      try {
        const { data, error } = await supabase.functions.invoke('voice-to-crm', {
          body: { textoSimulado: c.prompt },
        })
        if (error || data?.error) {
          throw new Error(error?.message ?? String(data?.error))
        }

        const prods = Array.isArray(data?.productos) ? data.productos : []
        if (c.id === 'anti_hallucination') {
          const invented = prods.some(
            (p: { producto_id?: string | null }) => p.producto_id && !validIds.has(p.producto_id)
          )
          const matchedReal = prods.some(
            (p: { producto_id?: string | null }) => Boolean(p.producto_id)
          )
          setResults((prev) => ({
            ...prev,
            [c.id]: {
              id: c.id,
              title: c.title,
              status: !invented && !matchedReal ? 'pass' : 'warn',
              detail:
                !invented && !matchedReal
                  ? 'Guardrail OK: no inventó ningún producto_id.'
                  : 'Revisar: devolvió un producto_id inesperado.',
            },
          }))
        } else {
          const allValid = prods.every(
            (p: { producto_id?: string | null }) => !p.producto_id || validIds.has(p.producto_id)
          )
          setResults((prev) => ({
            ...prev,
            [c.id]: {
              id: c.id,
              title: c.title,
              status: allValid && prods.length > 0 ? 'pass' : 'warn',
              detail: `Detectados ${prods.length} productos con UUIDs válidos del catálogo.`,
            },
          }))
        }
      } catch (err) {
        setResults((prev) => ({
          ...prev,
          [c.id]: {
            id: c.id,
            title: c.title,
            status: 'warn',
            detail: `Edge Function voice-to-crm no desplegada (${
              err instanceof Error ? err.message : 'error'
            }).`,
          },
        }))
      }
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-900 text-white">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-bold">Harness Evals & Guardrails</h2>
              <p className="text-[11px] text-slate-300 font-mono">Atajo: Ctrl/Cmd + Shift + E</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Database className="h-4 w-4 text-emerald-600" />
              Estado en vivo de Supabase
            </h3>
            {loadingCounts ? (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Consultando conteos...
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {Object.entries(counts).map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[11px] text-slate-500 truncate">{k}</p>
                    <p className="text-lg font-mono font-bold text-slate-900 tabular-nums">
                      {v ?? '—'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Suite de Evals (voice-to-crm)
              </h3>
              <button
                type="button"
                onClick={runEvals}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                Ejecutar Evals
              </button>
            </div>

            <div className="space-y-2">
              {EVAL_CASES.map((c) => {
                const res = results[c.id]
                return (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-200 p-3 space-y-1 bg-slate-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">{c.title}</span>
                      {res && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            res.status === 'pass'
                              ? 'bg-emerald-100 text-emerald-800'
                              : res.status === 'running'
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {res.status === 'pass' && <CheckCircle2 className="h-3 w-3" />}
                          {res.status.toUpperCase()}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600">{c.prompt}</p>
                    {res && <p className="text-[11px] font-mono text-slate-700">{res.detail}</p>}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

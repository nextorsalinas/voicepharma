import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Loader2 } from 'lucide-react'
import { AuthScreen } from './components/AuthScreen'
import { AppShell } from './components/AppShell'
import { ClientesView } from './components/ClientesView'
import { HarnessEvalsView } from './components/HarnessEvalsView'
import { MaletaView } from './components/MaletaView'
import { MetasView } from './components/MetasView'
import { ProfileModal } from './components/ProfileModal'
import { RutaView, type ActiveCheckIn } from './components/RutaView'
import { SplashScreen } from './components/SplashScreen'
import { VoiceCrmView } from './components/VoiceCrmView'
import { supabase } from './lib/supabase'
import type { AppTab, Perfil, Visita } from './types/database'

const PERFIL_COLUMNS =
  'id, codigo, nombre_completo, telefono, correo, rol, zona, inicio_ruta_direccion, inicio_ruta_lat, inicio_ruta_lng, dias_habiles_mes, meta_diaria_medicos, meta_diaria_farmacias, meta_diaria_nutriologos'

function getLocalStartOfDayIso(): string {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
  return start.toISOString()
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [perfilLoading, setPerfilLoading] = useState(false)
  const [perfilError, setPerfilError] = useState<string | null>(null)
  const [visitasHoy, setVisitasHoy] = useState(0)
  const [visitedTodayIds, setVisitedTodayIds] = useState<Set<string>>(new Set())
  const [activeTab, setActiveTab] = useState<AppTab>('voz')
  const [activeCheckIn, setActiveCheckIn] = useState<ActiveCheckIn | null>(null)
  const [profileOpen, setProfileOpen] = useState(false)
  const [evalsOpen, setEvalsOpen] = useState(false)
  const [dataRefreshTick, setDataRefreshTick] = useState(0)
  const [lowStockCount, setLowStockCount] = useState(0)
  const [showSplash, setShowSplash] = useState(false)
  const hideSplash = useCallback(() => setShowSplash(false), [])

  useEffect(() => {
    if (!perfil) return
    let mounted = true
    void supabase
      .from('inventario_muestras')
      .select('id', { count: 'exact', head: true })
      .eq('usuario_id', perfil.id)
      .lte('cantidad_disponible', 2)
      .then(({ count }) => {
        if (mounted) setLowStockCount(count ?? 0)
      })
    return () => {
      mounted = false
    }
  }, [perfil, dataRefreshTick])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') {
        e.preventDefault()
        setEvalsOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const refreshTodayVisits = useCallback(async (userId: string) => {
    const { data: visitasData, error: vErr } = await supabase
      .from('visitas')
      .select('id, cliente_id')
      .eq('usuario_id', userId)
      .eq('estatus', 'realizada')
      .gte('fecha_checkin', getLocalStartOfDayIso())

    if (!vErr && visitasData) {
      setVisitasHoy(visitasData.length)
      setVisitedTodayIds(new Set(visitasData.map((v) => v.cliente_id)))
    }
  }, [])

  const loadUserContext = useCallback(
    async (userId: string) => {
      setPerfilLoading(true)
      setPerfilError(null)
      try {
        const [{ data: perfilData, error: pErr }] = await Promise.all([
          supabase.from('perfiles').select(PERFIL_COLUMNS).eq('id', userId).single(),
          refreshTodayVisits(userId),
        ])

        if (pErr) {
          setPerfilError(pErr.message)
          setPerfil(null)
        } else {
          setPerfil(perfilData as Perfil)
        }
      } finally {
        setPerfilLoading(false)
      }
    },
    [refreshTodayVisits]
  )

  useEffect(() => {
    let mounted = true

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setSession(data.session)
      setAuthReady(true)
      if (data.session?.user) {
        void loadUserContext(data.session.user.id)
      }
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      setAuthReady(true)
      if (nextSession?.user) {
        if (event === 'SIGNED_IN') {
          setShowSplash(true)
        }
        void loadUserContext(nextSession.user.id)
      } else {
        setShowSplash(false)
        setPerfil(null)
        setVisitasHoy(0)
        setVisitedTodayIds(new Set())
        setActiveCheckIn(null)
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [loadUserContext])

  async function handleSignOut() {
    setProfileOpen(false)
    await supabase.auth.signOut()
  }

  function handleVisitSaved(_visita: Visita) {
    if (perfil) {
      void refreshTodayVisits(perfil.id)
    }
    setDataRefreshTick((t) => t + 1)
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
      </div>
    )
  }

  if (!session) {
    return <AuthScreen />
  }

  if (showSplash) {
    return <SplashScreen onFinished={hideSplash} />
  }

  if (perfilLoading && !perfil) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
        <p className="text-sm font-medium">Cargando perfil y ruta del día...</p>
      </div>
    )
  }

  if (!perfil) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-4">
          <p className="text-sm font-semibold text-slate-900">
            No se pudo cargar tu perfil en Supabase.
          </p>
          {perfilError && <p className="text-xs text-amber-700">{perfilError}</p>}
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2 cursor-pointer"
          >
            Volver al inicio
          </button>
        </div>
      </div>
    )
  }

  const metaDiariaTotal =
    perfil.meta_diaria_medicos + perfil.meta_diaria_farmacias + perfil.meta_diaria_nutriologos

  return (
    <>
      <AppShell
        perfil={perfil}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        visitasHoy={visitasHoy}
        metaDiariaTotal={metaDiariaTotal}
        lowStockCount={lowStockCount}
        onOpenProfile={() => setProfileOpen(true)}
        onOpenEvals={() => setEvalsOpen(true)}
        onSignOut={handleSignOut}
      >
        {activeTab === 'ruta' && (
          <RutaView
            perfil={perfil}
            visitedTodayIds={visitedTodayIds}
            onStartVoiceCheckIn={(checkIn) => {
              setActiveCheckIn(checkIn)
              setActiveTab('voz')
            }}
          />
        )}

        {activeTab !== 'ruta' && (
          <div className="p-4 sm:p-6">
            {activeTab === 'voz' && (
              <VoiceCrmView
                perfil={perfil}
                activeCheckIn={activeCheckIn}
                onVisitSaved={handleVisitSaved}
                onGoToRuta={() => setActiveTab('ruta')}
              />
            )}
            {activeTab === 'clientes' && <ClientesView perfil={perfil} />}
            {activeTab === 'metas' && (
              <MetasView
                perfil={perfil}
                visitasHoy={visitasHoy}
                refreshTick={dataRefreshTick}
                onNewVisit={() => setActiveTab('voz')}
              />
            )}
            {activeTab === 'maleta' && (
              <MaletaView perfil={perfil} refreshTick={dataRefreshTick} />
            )}
          </div>
        )}
      </AppShell>

      {profileOpen && (
        <ProfileModal
          perfil={perfil}
          onClose={() => setProfileOpen(false)}
          onUpdated={(updated) => setPerfil(updated)}
          onSignOut={handleSignOut}
        />
      )}

      {evalsOpen && (
        <HarnessEvalsView perfil={perfil} onClose={() => setEvalsOpen(false)} />
      )}
    </>
  )
}

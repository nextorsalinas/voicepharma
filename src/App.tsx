import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Briefcase, Loader2, MapPin, Mic, Target } from 'lucide-react'
import { AuthScreen } from './components/AuthScreen'
import { AppShell } from './components/AppShell'
import { ProfileModal } from './components/ProfileModal'
import { supabase } from './lib/supabase'
import type { AppTab, Perfil } from './types/database'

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
  const [activeTab, setActiveTab] = useState<AppTab>('ruta')
  const [profileOpen, setProfileOpen] = useState(false)

  const loadUserContext = useCallback(async (userId: string) => {
    setPerfilLoading(true)
    setPerfilError(null)
    try {
      const [{ data: perfilData, error: pErr }, { count, error: vErr }] = await Promise.all([
        supabase.from('perfiles').select(PERFIL_COLUMNS).eq('id', userId).single(),
        supabase
          .from('visitas')
          .select('id', { count: 'exact', head: true })
          .eq('usuario_id', userId)
          .eq('estatus', 'realizada')
          .gte('fecha_checkin', getLocalStartOfDayIso()),
      ])

      if (pErr) {
        setPerfilError(pErr.message)
        setPerfil(null)
      } else {
        setPerfil(perfilData as Perfil)
      }

      if (!vErr && typeof count === 'number') {
        setVisitasHoy(count)
      }
    } finally {
      setPerfilLoading(false)
    }
  }, [])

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
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setAuthReady(true)
      if (nextSession?.user) {
        void loadUserContext(nextSession.user.id)
      } else {
        setPerfil(null)
        setVisitasHoy(0)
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
        onOpenProfile={() => setProfileOpen(true)}
        onSignOut={handleSignOut}
      >
        <div className="p-4 sm:p-6">
          {activeTab === 'ruta' && (
            <TabPlaceholder
              icon={MapPin}
              title="Ruta del Día"
              description="Aquí cargaremos el mapa Leaflet con tus 12 paradas optimizadas y check-in GPS."
            />
          )}
          {activeTab === 'voz' && (
            <TabPlaceholder
              icon={Mic}
              title="Voice-to-CRM"
              description="Grabadora de voz conectada a Gemini para estructurar visitas y muestras en 1 toque."
            />
          )}
          {activeTab === 'metas' && (
            <TabPlaceholder
              icon={Target}
              title="Metas Mensuales"
              description="Avance en vivo de médicos, farmacias y nutriólogos desde v_avance_metas_representante."
            />
          )}
          {activeTab === 'maleta' && (
            <TabPlaceholder
              icon={Briefcase}
              title="Maleta de Muestras"
              description="Inventario en tiempo real de tus 20 productos con alertas de stock bajo."
            />
          )}
        </div>
      </AppShell>

      {profileOpen && (
        <ProfileModal
          perfil={perfil}
          onClose={() => setProfileOpen(false)}
          onUpdated={(updated) => setPerfil(updated)}
          onSignOut={handleSignOut}
        />
      )}
    </>
  )
}

function TabPlaceholder({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof MapPin
  title: string
  description: string
}) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 flex flex-col items-start gap-3">
      <div className="h-11 w-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{title}</h2>
        <p className="text-sm text-slate-600 mt-1">{description}</p>
      </div>
    </div>
  )
}

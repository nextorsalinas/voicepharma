import { useState, type FormEvent } from 'react'
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Mic,
  Play,
  User,
  UserCheck,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  DEMO_PASSWORD,
  getOrAssignDemoEmail,
  getSavedDemoEmail,
  PRESENTER_EMAIL,
} from '../lib/demoAuth'

const FLOW_STEPS = [
  { id: 'gps', label: '1. Geocerca', icon: MapPin },
  { id: 'voz', label: '2. Dicta o conversa', icon: Mic },
  { id: 'live', label: '3. Objetivos y muestras en tiempo real', icon: BarChart3 },
] as const

type LoadingMode = null | 'demo' | 'manual' | 'presenter'

export function AuthScreen() {
  const [savedDemoEmail] = useState<string | null>(() => getSavedDemoEmail())
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [loadingMode, setLoadingMode] = useState<LoadingMode>(null)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const isBusy = loadingMode !== null

  async function signInDemo(targetEmail: string, which: 'demo' | 'presenter') {
    if (isBusy) return
    setError(null)
    setInfo(null)
    setLoadingMode(which)
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: targetEmail,
        password: DEMO_PASSWORD,
      })
      if (authError) setError(authError.message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar la sesión demo.')
    } finally {
      setLoadingMode(null)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (isBusy) return
    const trimmedEmail = email.trim().toLowerCase()
    if (!trimmedEmail || !password) {
      setError('Ingresa tu correo electrónico y contraseña.')
      return
    }
    setError(null)
    setInfo(null)
    setLoadingMode('manual')
    try {
      if (mode === 'login') {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        })
        if (authError) setError(authError.message)
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: {
              full_name: fullName.trim() || trimmedEmail.split('@')[0],
              rol: 'representante',
            },
          },
        })
        if (signUpError) {
          setError(signUpError.message)
        } else if (!data.session) {
          setInfo('Cuenta creada. Revisa tu correo para confirmar tu acceso o inicia sesión.')
          setMode('login')
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de autenticación.')
    } finally {
      setLoadingMode(null)
    }
  }

  const inputClass =
    'w-full h-11 md:h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60'

  return (
    <div className="min-h-dvh md:h-dvh w-full max-w-full bg-slate-50 text-slate-900 overflow-x-hidden md:overflow-hidden flex flex-col">
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 w-full max-w-[1440px] mx-auto">
        {/* Columna storytelling */}
        <section className="min-w-0 min-h-0 md:col-span-7 bg-white md:border-r border-slate-200 px-4 sm:px-8 md:px-7 lg:px-12 py-2 sm:py-4 md:py-2 lg:py-4 flex flex-col justify-between gap-2 md:gap-2 md:overflow-hidden">
          <div className="min-w-0 space-y-2 sm:space-y-3 md:space-y-2 lg:space-y-3 max-w-xl md:my-auto">
            <div className="flex items-center max-w-full overflow-hidden py-0 my-0">
              <div className="md:hidden w-[280px] sm:w-[340px] max-w-full aspect-[4.4/1] overflow-hidden flex items-center justify-start">
                <img
                  src="/logo.webp"
                  alt="VoicePharma CRM"
                  className="w-[124%] max-w-none h-auto object-contain select-none pointer-events-none"
                />
              </div>
              <div className="hidden md:flex w-[420px] lg:w-[520px] xl:w-[600px] max-w-full aspect-[4.4/1] overflow-hidden items-center justify-center">
                <img
                  src="/logo.webp"
                  alt="VoicePharma CRM"
                  className="w-[124%] max-w-none h-auto object-contain select-none pointer-events-none"
                />
              </div>
            </div>

            <div className="space-y-2 md:space-y-2 lg:space-y-3">
              <h1 className="font-display font-bold text-[26px] sm:text-4xl md:text-[30px] lg:text-[40px] xl:text-[46px] tracking-tight text-slate-950 leading-[1.08] text-balance break-words">
                Tu voz llena el CRM en 15 segundos.
              </h1>
              <p className="text-sm sm:text-base md:text-[13px] lg:text-[15px] xl:text-base text-slate-600 leading-snug lg:leading-relaxed max-w-lg">
                Los representantes en campo pierden horas capturando visitas. Habla al salir del
                consultorio o farmacia: la IA estructura productos, valida tu ubicación a 200 m y
                descuenta tus muestras en 1 toque.
              </p>
            </div>

            <div
              aria-label="Flujo de captura en campo"
              className="flex flex-wrap items-center gap-1.5 lg:gap-2"
            >
              {FLOW_STEPS.map((step) => {
                const Icon = step.icon
                return (
                  <div
                    key={step.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/90 text-[11px] lg:text-xs font-semibold text-slate-800 max-w-full"
                  >
                    <Icon className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="truncate">{step.label}</span>
                  </div>
                )
              })}
            </div>

            {/* CTA demo en vivo */}
            <div className="pt-0.5 md:pt-5 lg:pt-7 xl:pt-8 space-y-2 max-w-md">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void signInDemo(getOrAssignDemoEmail(), 'demo')}
                className="w-full min-h-[48px] md:min-h-[44px] lg:min-h-[50px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-70 text-white font-display font-bold text-sm sm:text-base md:text-sm lg:text-base shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {loadingMode === 'demo' ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                    <span>Conectando representante en vivo...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current shrink-0" />
                    <span>Probar Demo en vivo</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </>
                )}
              </button>

              <p className="text-[11px] lg:text-xs text-slate-500 leading-snug break-words">
                {savedDemoEmail ? (
                  <>
                    Sesión asignada para este navegador:{' '}
                    <span className="font-mono font-medium text-slate-700 break-all">
                      {savedDemoEmail}
                    </span>{' '}
                    (sin colisiones con otros asistentes).
                  </>
                ) : (
                  'Asigna automáticamente un representante único en CDMX, GDL o MTY con cartera, metas y muestras reales en vivo.'
                )}
              </p>
            </div>
          </div>

          <div className="hidden md:flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 shrink-0">
            <span className="truncate">VoicePharma CRM · Fuerza de Ventas en Campo</span>
            <span className="font-mono text-slate-400 shrink-0">CDMX · GDL · MTY · 20 SKUs</span>
          </div>
        </section>

        {/* Columna de acceso */}
        <section className="min-w-0 min-h-0 md:col-span-5 px-4 sm:px-8 md:px-6 lg:px-10 py-5 sm:py-8 md:py-5 flex flex-col justify-center bg-slate-50 md:overflow-hidden">
          <div className="w-full max-w-md mx-auto space-y-4 md:space-y-3.5 lg:space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 md:p-5 lg:p-6 space-y-3.5 lg:space-y-4">
              <div>
                <h2 className="font-display font-bold text-lg md:text-base lg:text-lg text-slate-900">
                  {mode === 'login' ? 'Acceso con tu cuenta' : 'Crear cuenta'}
                </h2>
                <p className="text-xs md:text-[11px] lg:text-xs text-slate-500 mt-1">
                  {mode === 'login'
                    ? 'Inicia sesión con tus credenciales de representante para sincronizar tu territorio.'
                    : 'Regístrate como representante para comenzar a capturar visitas.'}
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 flex items-start gap-2 text-xs text-rose-800"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span className="break-words">{error}</span>
                </div>
              )}

              {info && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                  {info}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4 md:space-y-3 lg:space-y-3.5">
                {mode === 'signup' && (
                  <div>
                    <label htmlFor="signup-name" className="block text-xs font-semibold text-slate-700 mb-1">
                      Nombre completo
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="signup-name"
                        type="text"
                        required
                        disabled={isBusy}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ej. Laura Méndez"
                        className={inputClass}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1">
                    Correo electrónico
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="username"
                      required
                      disabled={isBusy}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="rep.cdmx.d1.r2@crm-suplementos.mx"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1">
                    Contraseña
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type="password"
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      required
                      minLength={6}
                      disabled={isBusy}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className={inputClass}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full min-h-[46px] md:min-h-[42px] lg:min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {loadingMode === 'manual' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{mode === 'login' ? 'Verificando acceso...' : 'Creando cuenta...'}</span>
                    </>
                  ) : (
                    <span>{mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}</span>
                  )}
                </button>
              </form>

              <p className="text-center text-xs text-slate-500">
                {mode === 'login' ? '¿Aún no tienes cuenta?' : '¿Ya tienes cuenta?'}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode(mode === 'login' ? 'signup' : 'login')
                    setError(null)
                    setInfo(null)
                  }}
                  className="font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                >
                  {mode === 'login' ? 'Regístrate' : 'Inicia sesión'}
                </button>
              </p>
            </div>

            <div className="text-center">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void signInDemo(PRESENTER_EMAIL, 'presenter')}
                className="w-full md:w-auto min-h-[44px] md:min-h-0 inline-flex items-center justify-center gap-2 rounded-xl md:rounded-none border border-slate-200 md:border-0 bg-white md:bg-transparent px-4 py-2.5 md:py-1 md:px-2 text-xs font-semibold md:font-medium text-slate-700 md:text-slate-500 hover:text-emerald-700 hover:border-emerald-300 md:underline decoration-slate-300 hover:decoration-emerald-500 underline-offset-4 transition-colors disabled:opacity-50 cursor-pointer shadow-2xs md:shadow-none"
              >
                {loadingMode === 'presenter' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                    <span>Entrando como Nestor Salinas...</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Entrar como Desarrollador (Nestor Salinas)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

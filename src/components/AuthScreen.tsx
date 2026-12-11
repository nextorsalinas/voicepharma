import { useState, type FormEvent } from 'react'
import {
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Mic,
  Sparkles,
  TrendingUp,
  User,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { DEMO_PASSWORD, getOrAssignDemoEmail, PRESENTER_EMAIL } from '../lib/demoAuth'

export function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [loading, setLoading] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  async function handleDemoLogin(targetEmail: string) {
    setError(null)
    setInfo(null)
    setDemoLoading(true)
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: targetEmail,
        password: DEMO_PASSWORD,
      })
      if (authError) {
        setError(authError.message)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar la sesión demo.')
    } finally {
      setDemoLoading(false)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setInfo(null)
    setLoading(true)
    try {
      if (mode === 'login') {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (authError) setError(authError.message)
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim() || email.split('@')[0],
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
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-center px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Columna Storytelling */}
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-3">
            <img
              src="/logo.webp"
              alt="Voicepharma CRM"
              className="h-12 w-12 rounded-2xl object-cover shadow-sm border border-slate-200 bg-white"
            />
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                Voicepharma CRM
              </span>
              <p className="text-xs text-slate-500 mt-0.5">
                Fuerza de ventas farmacéutica · Campo en tiempo real
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight">
              Tu voz llena el CRM en{' '}
              <span className="text-emerald-600">15 segundos.</span>
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              Los representantes en campo pierden horas capturando visitas. Habla al salir del
              consultorio o farmacia: la IA estructura productos, valida tu ubicación a 200 m y
              descuenta tus muestras en 1 toque.
            </p>
          </div>

          {/* 3 Micro-badges visuales del flujo */}
          <div className="flex flex-wrap gap-2.5">
            <div className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 shadow-xs">
              <MapPin className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>1. Check-in GPS (&lt;=200m)</span>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 shadow-xs">
              <Mic className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>2. Voz → JSON con Gemini</span>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 shadow-xs">
              <TrendingUp className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>3. Metas y Maleta en vivo</span>
            </div>
          </div>

          {/* CTA Demo en vivo (1 clic) */}
          <div className="rounded-2xl bg-white border border-emerald-200 p-4 sm:p-5 shadow-sm space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-emerald-600" />
                  Acceso instantáneo para jueces y demo
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Asigna automáticamente un representante exclusivo con 260 clientes y maleta propia
                  sin colisiones.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={demoLoading || loading}
              onClick={() => handleDemoLogin(getOrAssignDemoEmail())}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-60 text-white font-semibold text-sm sm:text-base px-5 py-3.5 transition-colors cursor-pointer shadow-sm"
            >
              {demoLoading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Conectando representante demo...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-5 w-5" />
                  Probar Demo en vivo (1 clic)
                </>
              )}
            </button>
          </div>
        </div>

        {/* Columna Login / Sign Up */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-7 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}
                </h2>
                <p className="text-xs text-slate-500">
                  Accede con tu cuenta de representante
                </p>
              </div>
              <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login')
                    setError(null)
                    setInfo(null)
                  }}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup')
                    setError(null)
                    setInfo(null)
                  }}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Registro
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800">
                {error}
              </div>
            )}

            {info && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800">
                {info}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nombre completo
                  </label>
                  <div className="relative">
                    <User className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ej. Laura Méndez"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Correo corporativo
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="rep.cdmx.d1.r2@crm-suplementos.mx"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || demoLoading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold text-sm px-4 py-2.5 transition-colors cursor-pointer"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}
              </button>
            </form>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
              <span>Modo presentación</span>
              <button
                type="button"
                disabled={demoLoading || loading}
                onClick={() => handleDemoLogin(PRESENTER_EMAIL)}
                className="text-slate-500 hover:text-emerald-700 underline underline-offset-2 cursor-pointer"
              >
                Entrar como Nestor Salinas (REP-CDMX-1-1)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

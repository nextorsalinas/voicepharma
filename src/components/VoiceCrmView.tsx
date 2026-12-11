import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowUp,
  AudioLines,
  CheckCircle2,
  FileText,
  Loader2,
  MapPin,
  Mic,
  Plus,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react'
import { useGeminiLive } from '../hooks/useGeminiLive'
import { formatDistance } from '../lib/geo'
import { supabase } from '../lib/supabase'
import type {
  Cliente,
  EstatusAnaquel,
  EstatusVisita,
  NivelInteres,
  Perfil,
  Producto,
  TipoInteraccion,
  Visita,
} from '../types/database'
import type { ActiveCheckIn } from './RutaView'

interface ExtractedProduct {
  producto_id: string | null
  nombre_detectado: string
  se_promociono: boolean
  muestras_entregadas: number
  estatus_anaquel: EstatusAnaquel
  ubicacion_exhibicion: string | null
  sugerido_resurtido: number
}

interface ExtractedVisit {
  transcripcion_audio: string
  tipo_interaccion: TipoInteraccion
  estatus_visita: EstatusVisita
  nivel_interes: NivelInteres
  objecion_detectada: string | null
  productos: ExtractedProduct[]
  proximo_paso: {
    accion: string
    fecha_iso: string | null
  }
  resumen_ejecutivo: string
}

interface VoiceCrmViewProps {
  perfil: Perfil
  activeCheckIn: ActiveCheckIn | null
  onVisitSaved: (visita: Visita) => void
  onGoToRuta: () => void
}

const PRESET_FARMACIA =
  'Visité Farmacia La Luz, dejé 3 muestras de MegaCalma, entregué 2 de NutriSol, y el GlucoDía está en stock bajo en mostrador; sugiero resurtir 10 piezas.'
const PRESET_MEDICO =
  'Visité a Lorenzo Herrera Tapia, le presenté MegaCalma y FlexiVida, le dejé 4 muestras de MegaCalma y quedó con interés alto; agendar seguimiento en 15 días.'

const VOICE_OPTIONS = [
  { id: 'Zephyr', label: 'Voz Zephyr · Natural' },
  { id: 'Aoede', label: 'Voz Aoede · Cálida' },
  { id: 'Kore', label: 'Voz Kore · Clara' },
] as const

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const result = String(reader.result ?? '')
      const commaIdx = result.indexOf(',')
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result)
    }
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

export function VoiceCrmView({
  perfil,
  activeCheckIn,
  onVisitSaved,
  onGoToRuta,
}: VoiceCrmViewProps) {
  const [voiceMode, setVoiceMode] = useState<'live' | 'dictado'>('live')
  const [selectedVoice, setSelectedVoice] = useState<string>('Zephyr')
  const [productos, setProductos] = useState<Producto[]>([])
  const [clientesFallback, setClientesFallback] = useState<Cliente[]>([])
  const [selectedClienteId, setSelectedClienteId] = useState<string>(
    activeCheckIn?.cliente.id ?? ''
  )

  const [notaTexto, setNotaTexto] = useState('')
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [analyzing, setAnalyzing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedVisita, setSavedVisita] = useState<Visita | null>(null)
  const [extracted, setExtracted] = useState<ExtractedVisit | null>(null)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const textInputRef = useRef<HTMLInputElement | null>(null)
  const live = useGeminiLive()
  const liveActive = live.status === 'connecting' || live.status === 'listening'

  useEffect(() => {
    if (activeCheckIn?.cliente.id) {
      setSelectedClienteId(activeCheckIn.cliente.id)
      setSavedVisita(null)
    }
  }, [activeCheckIn])

  useEffect(() => {
    let mounted = true
    async function loadCatalogAndClients() {
      const [{ data: prods }, { data: clis }] = await Promise.all([
        supabase
          .from('productos')
          .select('id, sku, nombre, categoria, presentacion, argumento_clave, activo')
          .eq('activo', true)
          .order('nombre'),
        supabase
          .from('clientes')
          .select(
            'id, tipo_cliente, nombre, especialidad_o_giro, segmento, direccion, telefono, correo, lat, lng, representante_id, zona'
          )
          .eq('representante_id', perfil.id)
          .limit(30),
      ])
      if (!mounted) return
      setProductos((prods ?? []) as Producto[])
      setClientesFallback((clis ?? []) as Cliente[])
      if (!activeCheckIn?.cliente.id && clis && clis.length > 0) {
        setSelectedClienteId((prev) => prev || clis[0].id)
      }
    }
    void loadCatalogAndClients()
    return () => {
      mounted = false
    }
  }, [perfil.id, activeCheckIn?.cliente.id])

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
    }
  }, [])

  const currentCliente: Cliente | null =
    activeCheckIn?.cliente ??
    clientesFallback.find((c) => c.id === selectedClienteId) ??
    null

  function speakConfirmation(text: string) {
    if (voiceMode !== 'live' || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return
    }
    try {
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(text)
      utter.lang = 'es-MX'
      utter.rate = 1.03
      window.speechSynthesis.speak(utter)
    } catch {
      // ignore speech synthesis errors
    }
  }

  async function acquireAudioStream(): Promise<MediaStream> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Tu navegador no soporta captura de audio (getUserMedia).')
    }

    try {
      return await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (firstErr) {
      // Si el dispositivo por defecto falla (NotReadableError: Could not start audio source),
      // intentamos con otro dispositivo de entrada disponible.
      const devices = await navigator.mediaDevices.enumerateDevices().catch(() => [])
      const audioInputs = devices.filter((d) => d.kind === 'audioinput' && d.deviceId)
      for (const dev of audioInputs) {
        try {
          return await navigator.mediaDevices.getUserMedia({
            audio: { deviceId: { exact: dev.deviceId } },
          })
        } catch {
          // probar siguiente dispositivo
        }
      }
      throw firstErr
    }
  }

  async function startRecording() {
    setError(null)
    setSavedVisita(null)
    try {
      const stream = await acquireAudioStream()
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : undefined
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream)
      chunksRef.current = []

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data)
      }

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        if (timerRef.current) {
          window.clearInterval(timerRef.current)
          timerRef.current = null
        }
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        const base64 = await blobToBase64(blob)
        await analyzeWithEdgeFunction({
          audioBase64: base64,
          mimeType: recorder.mimeType || 'audio/webm',
        })
      }

      mediaRecorderRef.current = recorder
      recorder.start()
      setRecording(true)
      setSeconds(0)
      timerRef.current = window.setInterval(() => {
        setSeconds((s) => s + 1)
      }, 1000)
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Error desconocido'
      if (rawMsg.toLowerCase().includes('could not start audio source')) {
        setError(
          'El micrófono está ocupado por otra aplicación o bloqueado en la privacidad de Windows (Could not start audio source). Cierra Zoom/Teams/OBS o escribe directamente abajo.'
        )
      } else {
        setError(`No se pudo acceder al micrófono: ${rawMsg}`)
      }
      textInputRef.current?.focus()
    }
  }

  useEffect(() => {
    if (live.error) {
      setError(`Gemini Live: ${live.error} Cambié a modo Dictado para que no pierdas la visita.`)
      setVoiceMode('dictado')
    }
  }, [live.error])

  async function startLive() {
    setError(null)
    setSavedVisita(null)
    setExtracted(null)
    // Si falla (p. ej. WebSocket bloqueado), el efecto de live.error pasa a Dictado (Plan B)
    await live.start({
      voiceName: selectedVoice,
      cliente: currentCliente
        ? {
            nombre: currentCliente.nombre,
            tipo_cliente: currentCliente.tipo_cliente,
            especialidad_o_giro: currentCliente.especialidad_o_giro ?? undefined,
          }
        : null,
    })
  }

  function finishLive() {
    const transcript = live.stop()
    if (transcript) {
      setNotaTexto(transcript)
      void analyzeWithEdgeFunction({ textoSimulado: transcript })
    } else {
      setError('No se escuchó ninguna nota en la conversación. Intenta de nuevo o usa Dictado.')
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop()
      setRecording(false)
    }
  }

  function buildFallbackExtraction(text: string): ExtractedVisit {
    const lower = text.toLowerCase()
    const isFarmacia =
      lower.includes('farmacia') ||
      lower.includes('anaquel') ||
      lower.includes('stock') ||
      lower.includes('resurtir') ||
      currentCliente?.tipo_cliente === 'farmacia'

    const detected: ExtractedProduct[] = []
    for (const p of productos) {
      if (lower.includes(p.nombre.toLowerCase())) {
        const regex = new RegExp(`(\\d+)\\s*(?:muestras?|piezas?)?\\s*(?:de\\s*)?${p.nombre}`, 'i')
        const match = text.match(regex)
        const muestras = match ? Number(match[1]) : 0
        const stockBajo = lower.includes('stock bajo') && p.nombre.toLowerCase().includes('gluco')
        detected.push({
          producto_id: p.id,
          nombre_detectado: p.nombre,
          se_promociono: true,
          muestras_entregadas: stockBajo ? 0 : muestras || 2,
          estatus_anaquel: stockBajo ? 'stock_bajo' : isFarmacia ? 'en_stock' : 'no_aplica',
          ubicacion_exhibicion: stockBajo ? 'Mostrador' : null,
          sugerido_resurtido: stockBajo ? 10 : 0,
        })
      }
    }

    return {
      transcripcion_audio: text,
      tipo_interaccion: isFarmacia ? 'auditoria_farmacia' : 'promocion_medica',
      estatus_visita: 'realizada',
      nivel_interes: lower.includes('interés alto') || lower.includes('alto') ? 'alto' : 'medio',
      objecion_detectada: null,
      productos: detected,
      proximo_paso: {
        accion: isFarmacia
          ? 'Confirmar orden de resurtido con distribuidor'
          : 'Dar seguimiento clínico en 15 días',
        fecha_iso: new Date(Date.now() + 15 * 86400000).toISOString(),
      },
      resumen_ejecutivo: text,
    }
  }

  async function analyzeWithEdgeFunction(payload: {
    audioBase64?: string
    mimeType?: string
    textoSimulado?: string
  }) {
    setAnalyzing(true)
    setError(null)
    setSavedVisita(null)
    try {
      const { data, error: fnError } = await supabase.functions.invoke('voice-to-crm', {
        body: {
          ...payload,
          voiceName: selectedVoice,
          cliente: currentCliente
            ? {
                id: currentCliente.id,
                nombre: currentCliente.nombre,
                tipo_cliente: currentCliente.tipo_cliente,
                especialidad_o_giro: currentCliente.especialidad_o_giro,
              }
            : undefined,
        },
      })

      if (fnError) throw new Error(fnError.message)
      if (data?.error) throw new Error(String(data.error))

      const parsed = data as ExtractedVisit
      setExtracted(parsed)
      speakConfirmation(
        `Listo, estructuré la visita con ${parsed.productos.length} productos. Revisa y confirma en un toque.`
      )
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al invocar voice-to-crm'
      if (payload.textoSimulado) {
        const fallback = buildFallbackExtraction(payload.textoSimulado)
        setError(
          `Edge Function voice-to-crm no disponible (${msg}). Se cargó la extracción local para que puedas editar y guardar.`
        )
        setExtracted(fallback)
        speakConfirmation(
          `Listo, detecté ${fallback.productos.length} productos. Puedes confirmar y guardar la visita.`
        )
      } else {
        setError(
          `Error en Edge Function voice-to-crm: ${msg}. Verifica el despliegue y GEMINI_API_KEY en Supabase Secrets.`
        )
      }
    } finally {
      setAnalyzing(false)
    }
  }

  async function handleConfirmAndSave() {
    if (!extracted || !currentCliente) return
    setSaving(true)
    setError(null)

    try {
      const latCheckin = activeCheckIn?.latCheckin ?? currentCliente.lat ?? null
      const lngCheckin = activeCheckIn?.lngCheckin ?? currentCliente.lng ?? null

      const { data: visitaData, error: visitaError } = await supabase
        .from('visitas')
        .insert({
          usuario_id: perfil.id,
          cliente_id: currentCliente.id,
          fecha_checkin: new Date().toISOString(),
          fecha_checkout: new Date().toISOString(),
          lat_checkin: latCheckin,
          lng_checkin: lngCheckin,
          estatus: extracted.estatus_visita,
          tipo_interaccion: extracted.tipo_interaccion,
          nivel_interes: extracted.nivel_interes,
          objecion_detectada: extracted.objecion_detectada || null,
          proximo_paso: extracted.proximo_paso?.accion || null,
          fecha_proximo_paso: extracted.proximo_paso?.fecha_iso || null,
          transcripcion_audio: extracted.transcripcion_audio,
          resumen_ejecutivo: extracted.resumen_ejecutivo,
          datos_extraidos_json: extracted,
        })
        .select()
        .single()

      if (visitaError || !visitaData) {
        throw new Error(visitaError?.message ?? 'No se pudo insertar la visita.')
      }

      const detallesValidos = extracted.productos
        .filter((p) => Boolean(p.producto_id))
        .map((p) => ({
          visita_id: visitaData.id,
          producto_id: p.producto_id as string,
          se_promociono: p.se_promociono,
          muestras_entregadas: Math.max(0, Number(p.muestras_entregadas) || 0),
          estatus_anaquel: p.estatus_anaquel,
          ubicacion_exhibicion: p.ubicacion_exhibicion || null,
          sugerido_resurtido: Math.max(0, Number(p.sugerido_resurtido) || 0),
        }))

      if (detallesValidos.length > 0) {
        const { error: detError } = await supabase
          .from('detalle_visita_productos')
          .insert(detallesValidos)

        if (detError) {
          throw new Error(`Visita guardada, pero error en productos: ${detError.message}`)
        }
      }

      const saved = visitaData as Visita
      setSavedVisita(saved)
      setExtracted(null)
      setNotaTexto('')
      onVisitSaved(saved)
      speakConfirmation('Visita guardada y muestras descontadas de tu maleta.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar visita.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Cliente activo / selector compacto */}
      <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        {activeCheckIn ? (
          <>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                Check-in GPS activo
              </p>
              <p className="text-sm font-bold text-slate-900 truncate">
                {activeCheckIn.cliente.nombre}
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-mono font-semibold border ${
                activeCheckIn.coincideUbicacion
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              {formatDistance(activeCheckIn.distanciaMetros)} ·{' '}
              {activeCheckIn.coincideUbicacion ? '<=200m' : '>200m'}
            </span>
          </>
        ) : (
          <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex-1 min-w-0">
              <select
                value={selectedClienteId}
                onChange={(e) => setSelectedClienteId(e.target.value)}
                aria-label="Seleccionar cliente"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-medium text-slate-900 focus:border-emerald-600 focus:outline-none"
              >
                {clientesFallback.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre} ({c.tipo_cliente})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={onGoToRuta}
              className="rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-slate-700 hover:text-emerald-700 px-3 py-2 text-xs font-semibold cursor-pointer shrink-0"
            >
              Elegir en Ruta
            </button>
          </div>
        )}
      </div>

      {/* Confirmación de visita guardada */}
      {savedVisita && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-emerald-900 space-y-0.5">
            <p className="font-bold">Visita guardada y muestras descontadas en tiempo real.</p>
            <p className="font-mono text-xs">
              Geocerca Postgres: {formatDistance(savedVisita.distancia_metros)} ·{' '}
              {savedVisita.coincide_ubicacion ? 'En sitio (<=200m)' : 'Fuera de rango (>200m)'}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Hero VoicePharma Live / Dictado */}
      <div className="rounded-3xl bg-white border border-slate-200 px-4 py-8 sm:px-8 sm:py-10 shadow-xs flex flex-col items-center text-center space-y-6">
        {/* Toggle Pill: VoicePharma Live | Dictado */}
        <div className="inline-flex items-center rounded-full bg-slate-100 p-1 border border-slate-200/80">
          <button
            type="button"
            onClick={() => setVoiceMode('live')}
            disabled={liveActive || recording}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              voiceMode === 'live'
                ? 'bg-white text-emerald-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <AudioLines className="h-4 w-4 text-emerald-600" />
            VoicePharma Live
          </button>
          <button
            type="button"
            onClick={() => setVoiceMode('dictado')}
            disabled={liveActive || recording}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              voiceMode === 'dictado'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Mic className="h-4 w-4" />
            Dictado
          </button>
        </div>

        {/* Botón circular central esmeralda */}
        <div className="flex flex-col items-center space-y-3">
          <button
            type="button"
            disabled={analyzing || live.status === 'connecting'}
            onClick={() => {
              if (voiceMode === 'live') {
                if (liveActive) finishLive()
                else void startLive()
              } else if (recording) {
                stopRecording()
              } else {
                void startRecording()
              }
            }}
            aria-label={
              voiceMode === 'live'
                ? liveActive
                  ? 'Terminar conversación'
                  : 'Conversar en vivo'
                : recording
                  ? 'Detener grabación'
                  : 'Iniciar grabación'
            }
            className={`h-24 w-24 rounded-full flex items-center justify-center text-white shadow-lg transition-all cursor-pointer disabled:opacity-60 ${
              recording || live.status === 'listening'
                ? `bg-amber-500 hover:bg-amber-600 ring-8 ring-amber-500/20 scale-105 ${live.speaking ? 'animate-pulse' : ''}`
                : 'bg-emerald-600 hover:bg-emerald-700 hover:scale-105 ring-8 ring-emerald-500/10'
            }`}
          >
            {analyzing || live.status === 'connecting' ? (
              <Loader2 className="h-9 w-9 animate-spin" />
            ) : recording || live.status === 'listening' ? (
              <Square className="h-8 w-8 fill-current" />
            ) : voiceMode === 'live' ? (
              <AudioLines className="h-10 w-10" />
            ) : (
              <Mic className="h-10 w-10" />
            )}
          </button>

          <p className="text-sm font-medium text-slate-700">
            {analyzing
              ? 'Procesando con Gemini...'
              : live.status === 'connecting'
              ? 'Conectando con Gemini Live...'
              : live.status === 'listening'
              ? live.speaking
                ? 'Vera está hablando... (puedes interrumpirla)'
                : 'Te escucho. Toca para terminar y generar la tarjeta'
              : recording
              ? `Escuchando... ${seconds}s (toca para detener)`
              : voiceMode === 'live'
              ? 'Toca para conversar en vivo'
              : 'Toca para dictar tu nota'}
          </p>

          {voiceMode === 'live' && (
            <div className="inline-flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-emerald-600" />
              <select
                value={selectedVoice}
                onChange={(e) => setSelectedVoice(e.target.value)}
                disabled={liveActive}
                aria-label="Seleccionar voz"
                className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs focus:border-emerald-600 focus:outline-none cursor-pointer"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {voiceMode === 'live' && live.turns.length > 0 && (
          <div
            aria-live="polite"
            className="w-full max-w-xl max-h-56 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2 text-left"
          >
            {live.turns.map((t, i) => (
              <div key={i} className={`flex ${t.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <p
                  className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-xs sm:text-sm leading-snug ${
                    t.role === 'user'
                      ? 'bg-emerald-600 text-white rounded-br-md'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-bl-md'
                  }`}
                >
                  {t.text}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Barra de input tipo pill: "Dime qué necesitas hacer..." */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!notaTexto.trim() || analyzing) return
            if (live.status === 'listening') {
              if (live.sendText(notaTexto)) setNotaTexto('')
              return
            }
            void analyzeWithEdgeFunction({ textoSimulado: notaTexto.trim() })
          }}
          className="w-full max-w-xl"
        >
          <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white pl-5 pr-2 py-2 shadow-sm focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/15">
            <input
              ref={textInputRef}
              type="text"
              value={notaTexto}
              onChange={(e) => setNotaTexto(e.target.value)}
              placeholder="Dime qué necesitas hacer..."
              className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={analyzing || !notaTexto.trim()}
              aria-label="Enviar"
              className="h-9 w-9 rounded-full bg-slate-100 hover:bg-emerald-600 hover:text-white disabled:opacity-50 text-slate-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              {analyzing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className="h-4 w-4" />
              )}
            </button>
          </div>
        </form>

        {/* Plan B: 2 botones rápidos de nota simulada */}
        <div className="w-full max-w-xl pt-2 flex flex-wrap items-center justify-center gap-2">
          <span className="text-[11px] font-medium text-slate-400">Demo rápido:</span>
          <button
            type="button"
            disabled={analyzing || recording}
            onClick={() => {
              setNotaTexto(PRESET_FARMACIA)
              void analyzeWithEdgeFunction({ textoSimulado: PRESET_FARMACIA })
            }}
            className="rounded-full border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 px-3 py-1 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-60"
          >
            Ejemplo Farmacia
          </button>
          <button
            type="button"
            disabled={analyzing || recording}
            onClick={() => {
              setNotaTexto(PRESET_MEDICO)
              void analyzeWithEdgeFunction({ textoSimulado: PRESET_MEDICO })
            }}
            className="rounded-full border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 px-3 py-1 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-60"
          >
            Ejemplo Médico
          </button>
        </div>
      </div>

      {/* Tarjeta editable en 1 toque */}
      {extracted && (
        <div className="rounded-2xl bg-white border border-emerald-200 p-4 sm:p-6 space-y-5 shadow-sm">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileText className="h-4 w-4 text-emerald-600" />
              Vista previa editable (1 toque)
            </h3>
            <span className="text-xs font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
              {extracted.productos.length} productos
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tipo interacción
              </label>
              <select
                value={extracted.tipo_interaccion}
                onChange={(e) =>
                  setExtracted({
                    ...extracted,
                    tipo_interaccion: e.target.value as TipoInteraccion,
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium"
              >
                <option value="promocion_medica">Promoción médica</option>
                <option value="auditoria_farmacia">Auditoría farmacia</option>
                <option value="mixta">Mixta</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Estatus</label>
              <select
                value={extracted.estatus_visita}
                onChange={(e) =>
                  setExtracted({
                    ...extracted,
                    estatus_visita: e.target.value as EstatusVisita,
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium"
              >
                <option value="realizada">Realizada</option>
                <option value="fallida">Fallida</option>
                <option value="reprogramada">Reprogramada</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nivel de interés
              </label>
              <select
                value={extracted.nivel_interes}
                onChange={(e) =>
                  setExtracted({
                    ...extracted,
                    nivel_interes: e.target.value as NivelInteres,
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium"
              >
                <option value="alto">Alto</option>
                <option value="medio">Medio</option>
                <option value="bajo">Bajo</option>
                <option value="n/a">N/A</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Resumen ejecutivo
            </label>
            <textarea
              rows={2}
              value={extracted.resumen_ejecutivo}
              onChange={(e) => setExtracted({ ...extracted, resumen_ejecutivo: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Objeción detectada
              </label>
              <input
                type="text"
                value={extracted.objecion_detectada ?? ''}
                onChange={(e) =>
                  setExtracted({ ...extracted, objecion_detectada: e.target.value || null })
                }
                placeholder="Ninguna"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Próximo paso
              </label>
              <input
                type="text"
                value={extracted.proximo_paso?.accion ?? ''}
                onChange={(e) =>
                  setExtracted({
                    ...extracted,
                    proximo_paso: {
                      ...extracted.proximo_paso,
                      accion: e.target.value,
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                Productos y muestras a descontar
              </span>
              <button
                type="button"
                onClick={() =>
                  setExtracted({
                    ...extracted,
                    productos: [
                      ...extracted.productos,
                      {
                        producto_id: productos[0]?.id ?? null,
                        nombre_detectado: productos[0]?.nombre ?? '',
                        se_promociono: true,
                        muestras_entregadas: 1,
                        estatus_anaquel: 'no_aplica',
                        ubicacion_exhibicion: null,
                        sugerido_resurtido: 0,
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar producto
              </button>
            </div>

            {extracted.productos.map((item, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
              >
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Producto (Catálogo)
                  </label>
                  <select
                    value={item.producto_id ?? ''}
                    onChange={(e) => {
                      const next = [...extracted.productos]
                      const prod = productos.find((p) => p.id === e.target.value)
                      next[idx] = {
                        ...next[idx],
                        producto_id: e.target.value || null,
                        nombre_detectado: prod?.nombre ?? next[idx].nombre_detectado,
                      }
                      setExtracted({ ...extracted, productos: next })
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">-- Sin coincidencia en catálogo --</option>
                    {productos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre} ({p.sku})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Muestras
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={item.muestras_entregadas}
                    onChange={(e) => {
                      const next = [...extracted.productos]
                      next[idx] = {
                        ...next[idx],
                        muestras_entregadas: Math.max(0, Number(e.target.value) || 0),
                      }
                      setExtracted({ ...extracted, productos: next })
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono tabular-nums"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Anaquel
                  </label>
                  <select
                    value={item.estatus_anaquel}
                    onChange={(e) => {
                      const next = [...extracted.productos]
                      next[idx] = {
                        ...next[idx],
                        estatus_anaquel: e.target.value as EstatusAnaquel,
                      }
                      setExtracted({ ...extracted, productos: next })
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="no_aplica">No aplica</option>
                    <option value="en_stock">En stock</option>
                    <option value="stock_bajo">Stock bajo</option>
                    <option value="agotado">Agotado</option>
                  </select>
                </div>

                <div className="sm:col-span-1">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Resurtir
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={item.sugerido_resurtido}
                    onChange={(e) => {
                      const next = [...extracted.productos]
                      next[idx] = {
                        ...next[idx],
                        sugerido_resurtido: Math.max(0, Number(e.target.value) || 0),
                      }
                      setExtracted({ ...extracted, productos: next })
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-mono tabular-nums"
                  />
                </div>

                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const next = extracted.productos.filter((_, i) => i !== idx)
                      setExtracted({ ...extracted, productos: next })
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 cursor-pointer"
                    title="Quitar producto"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setExtracted(null)}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Descartar
            </button>
            <button
              type="button"
              disabled={saving || !currentCliente}
              onClick={handleConfirmAndSave}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-5 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer shadow-sm"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Confirmar y Guardar Visita
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

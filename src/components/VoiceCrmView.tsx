import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowUp,
  AudioLines,
  CheckCircle2,
  FileText,
  Loader2,
  MapPin,
  Plus,
  Square,
  Trash2,
} from 'lucide-react'
import { buildDailyRoute, formatDistance } from '../lib/geo'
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

interface ChatMessage {
  role: 'user' | 'assistant'
  text: string
}

interface InventarioItem {
  producto_id: string
  cantidad_disponible: number
  productos: { nombre: string; sku: string } | { nombre: string; sku: string }[] | null
}

interface VoiceCrmViewProps {
  perfil: Perfil
  activeCheckIn: ActiveCheckIn | null
  onVisitSaved: (visita: Visita) => void
  onGoToRuta: () => void
}

function getLocalStartOfDayIso(): string {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString()
}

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
}: VoiceCrmViewProps) {
  const [productos, setProductos] = useState<Producto[]>([])
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [visitedTodayIds, setVisitedTodayIds] = useState<Set<string>>(new Set())
  const [inventario, setInventario] = useState<InventarioItem[]>([])
  const [matchedCliente, setMatchedCliente] = useState<Cliente | null>(null)

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: `Hola ${perfil.nombre_completo.split(' ')[0]}, soy tu Agente VoicePharma. Puedes dictarme una visita para guardarla o preguntarme por tu plan del día y tus muestras.`,
    },
  ])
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
  const chatEndRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  useEffect(() => {
    if (activeCheckIn?.cliente) {
      setMatchedCliente(activeCheckIn.cliente)
      setSavedVisita(null)
    }
  }, [activeCheckIn])

  useEffect(() => {
    let mounted = true
    async function loadAgentContext() {
      const [{ data: prods }, { data: clis }, { data: vis }, { data: inv }] = await Promise.all([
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
          .limit(300),
        supabase
          .from('visitas')
          .select('cliente_id')
          .eq('usuario_id', perfil.id)
          .eq('estatus', 'realizada')
          .gte('fecha_checkin', getLocalStartOfDayIso()),
        supabase
          .from('inventario_muestras')
          .select('producto_id, cantidad_disponible, productos(nombre, sku)')
          .eq('usuario_id', perfil.id),
      ])

      if (!mounted) return
      setProductos((prods ?? []) as Producto[])
      setClientes((clis ?? []) as Cliente[])
      setVisitedTodayIds(new Set((vis ?? []).map((v) => v.cliente_id)))
      setInventario((inv ?? []) as unknown as InventarioItem[])
    }
    void loadAgentContext()
    return () => {
      mounted = false
    }
  }, [perfil.id])

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
    }
  }, [])

  const dailyPlan = useMemo(() => buildDailyRoute(clientes, perfil), [clientes, perfil])
  const nextStop = useMemo(
    () => dailyPlan.find((c) => !visitedTodayIds.has(c.id)) ?? dailyPlan[0] ?? null,
    [dailyPlan, visitedTodayIds]
  )

  const targetCliente: Cliente | null =
    activeCheckIn?.cliente ?? matchedCliente ?? nextStop ?? clientes[0] ?? null

  function speakText(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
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

  function appendExchange(userText: string, assistantText: string, shouldSpeak = false) {
    setChatMessages((prev) => [
      ...prev,
      { role: 'user', text: userText },
      { role: 'assistant', text: assistantText },
    ])
    if (shouldSpeak) speakText(assistantText)
  }

  function findClientInText(text: string): Cliente | null {
    const norm = text.toLowerCase()
    for (const c of dailyPlan) {
      if (norm.includes(c.nombre.toLowerCase())) return c
    }
    for (const c of clientes) {
      if (norm.includes(c.nombre.toLowerCase())) return c
    }
    return null
  }

  function tryHandleQuery(text: string, shouldSpeak = false): boolean {
    const q = text.toLowerCase().trim()

    const isVisitIntent =
      q.includes('visité') ||
      q.includes('visite') ||
      q.includes('dejé') ||
      q.includes('deje') ||
      q.includes('entregué') ||
      q.includes('entregue') ||
      q.includes('presenté') ||
      q.includes('presente') ||
      q.includes('muestras de') ||
      q.includes('stock bajo') ||
      q.includes('agotado') ||
      q.includes('resurtir') ||
      q.includes('registrar visita')

    if (isVisitIntent) return false

    // 1. Consulta del plan del día / ruta / siguiente parada
    if (
      q.includes('plan') ||
      q.includes('ruta') ||
      q.includes('parada') ||
      q.includes('siguiente') ||
      q.includes('toca') ||
      q.includes('agenda') ||
      q.includes('visitas hoy')
    ) {
      const doneCount = dailyPlan.filter((c) => visitedTodayIds.has(c.id)).length
      if (dailyPlan.length === 0) {
        appendExchange(text, 'Aún estoy cargando tus paradas del día. Intenta en un segundo.', shouldSpeak)
        return true
      }

      const nextLine = nextStop
        ? `Tu siguiente parada es ${nextStop.nombre} (${nextStop.especialidad_o_giro})${
            nextStop.direccion ? ` en ${nextStop.direccion}` : ''
          }.`
        : 'Ya completaste todas las paradas de tu plan del día.'

      const summaryList = dailyPlan
        .slice(0, 5)
        .map((c, idx) => `${idx + 1}. ${c.nombre} ${visitedTodayIds.has(c.id) ? '(Visitado)' : '(Pendiente)'}`)
        .join(' · ')

      appendExchange(
        text,
        `Llevas ${doneCount} de ${dailyPlan.length} paradas hoy. ${nextLine} Primeras paradas: ${summaryList}.`,
        shouldSpeak
      )
      return true
    }

    // 2. Consulta de muestras / stock / maleta
    if (
      q.includes('muestra') ||
      q.includes('maleta') ||
      q.includes('stock') ||
      q.includes('inventario')
    ) {
      const total = inventario.reduce((acc, item) => acc + item.cantidad_disponible, 0)
      const bajos = inventario
        .filter((i) => i.cantidad_disponible <= 2)
        .map((i) => {
          const p = Array.isArray(i.productos) ? i.productos[0] : i.productos
          return `${p?.nombre ?? 'Producto'} (${i.cantidad_disponible})`
        })

      const reply =
        bajos.length > 0
          ? `Tienes ${total} muestras en tu maleta. En alerta baja (<=2 pzas): ${bajos.join(', ')}.`
          : `Tienes ${total} muestras disponibles en tu maleta y ningún producto en alerta baja.`
      appendExchange(text, reply, shouldSpeak)
      return true
    }

    // 3. Consulta de argumento clave de algún producto
    const prodMatch = productos.find((p) => q.includes(p.nombre.toLowerCase()))
    if (prodMatch) {
      appendExchange(
        text,
        `${prodMatch.nombre} (${prodMatch.presentacion}): ${
          prodMatch.argumento_clave ?? 'Sin argumento clave registrado.'
        }`,
        shouldSpeak
      )
      return true
    }

    // 4. Saludos / ayuda general
    if (
      q === 'hola' ||
      q.includes('buenos días') ||
      q.includes('buenas tardes') ||
      q.includes('ayuda') ||
      q.includes('qué puedes hacer') ||
      q.includes('que puedes hacer')
    ) {
      appendExchange(
        text,
        'Puedo consultar tu plan del día (12 paradas), revisar las muestras de tu maleta o registrar una visita por voz o texto. Por ejemplo, dime: "¿Cuál es mi plan del día?" o cuéntame qué muestras entregaste en tu visita.',
        shouldSpeak
      )
      return true
    }

    return false
  }

  async function acquireAudioStream(): Promise<MediaStream> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Tu navegador no soporta captura de audio (getUserMedia).')
    }

    try {
      return await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (firstErr) {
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
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : undefined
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
        await analyzeWithEdgeFunction(
          {
            audioBase64: base64,
            mimeType: recorder.mimeType || 'audio/webm',
          },
          true
        )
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
          'El micrófono está ocupado por otra app o bloqueado en Windows. Escribe tu consulta o visita abajo.'
        )
      } else {
        setError(`No se pudo acceder al micrófono: ${rawMsg}`)
      }
      textInputRef.current?.focus()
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
      targetCliente?.tipo_cliente === 'farmacia'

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

  async function analyzeWithEdgeFunction(
    payload: {
      audioBase64?: string
      mimeType?: string
      textoSimulado?: string
    },
    fromMic = false
  ) {
    if (payload.textoSimulado && tryHandleQuery(payload.textoSimulado, fromMic)) {
      setNotaTexto('')
      return
    }

    const detectedCliente = payload.textoSimulado
      ? findClientInText(payload.textoSimulado)
      : null
    if (detectedCliente && !activeCheckIn) {
      setMatchedCliente(detectedCliente)
    }
    const clienteParaEnvio = activeCheckIn?.cliente ?? detectedCliente ?? targetCliente

    setAnalyzing(true)
    setError(null)
    setSavedVisita(null)
    try {
      const { data, error: fnError } = await supabase.functions.invoke('voice-to-crm', {
        body: {
          ...payload,
          cliente: clienteParaEnvio
            ? {
                id: clienteParaEnvio.id,
                nombre: clienteParaEnvio.nombre,
                tipo_cliente: clienteParaEnvio.tipo_cliente,
                especialidad_o_giro: clienteParaEnvio.especialidad_o_giro,
              }
            : undefined,
        },
      })

      if (fnError) throw new Error(fnError.message)
      if (data?.error) throw new Error(String(data.error))

      const parsed = data as ExtractedVisit
      const userTranscript = parsed.transcripcion_audio || payload.textoSimulado || 'Nota de voz'

      if (!payload.textoSimulado && tryHandleQuery(userTranscript, fromMic)) {
        return
      }

      const postMatch = findClientInText(userTranscript)
      if (postMatch && !activeCheckIn) {
        setMatchedCliente(postMatch)
      }
      const finalCliente = activeCheckIn?.cliente ?? postMatch ?? clienteParaEnvio

      setExtracted(parsed)
      setNotaTexto('')
      appendExchange(
        userTranscript,
        `Listo, preparé el registro de tu visita${
          finalCliente ? ` con ${finalCliente.nombre}` : ''
        } (${parsed.productos.length} productos). Revísalo abajo y confirma en un toque.`,
        fromMic
      )
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al invocar voice-to-crm'
      if (payload.textoSimulado) {
        const fallback = buildFallbackExtraction(payload.textoSimulado)
        setExtracted(fallback)
        setNotaTexto('')
        appendExchange(
          payload.textoSimulado,
          `Preparé el borrador de la visita${
            clienteParaEnvio ? ` con ${clienteParaEnvio.nombre}` : ''
          } (${fallback.productos.length} productos). Confírmalo abajo para guardarlo.`,
          fromMic
        )
      } else {
        setError(`No pude procesar el audio (${msg}).`)
      }
    } finally {
      setAnalyzing(false)
    }
  }

  async function handleConfirmAndSave() {
    if (!extracted || !targetCliente) return
    setSaving(true)
    setError(null)

    try {
      const latCheckin = activeCheckIn?.latCheckin ?? targetCliente.lat ?? null
      const lngCheckin = activeCheckIn?.lngCheckin ?? targetCliente.lng ?? null

      const { data: visitaData, error: visitaError } = await supabase
        .from('visitas')
        .insert({
          usuario_id: perfil.id,
          cliente_id: targetCliente.id,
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
      setVisitedTodayIds((prev) => new Set([...prev, targetCliente.id]))
      setExtracted(null)
      setNotaTexto('')
      onVisitSaved(saved)

      const confirmMsg = `Visita con ${targetCliente.nombre} guardada y muestras descontadas de tu maleta.`
      setChatMessages((prev) => [...prev, { role: 'assistant', text: confirmMsg }])
      speakText(confirmMsg)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar visita.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Badge sutil solo si viene con Check-in GPS desde Ruta */}
      {activeCheckIn && (
        <div className="rounded-2xl bg-white border border-emerald-200 px-4 py-2.5 flex items-center justify-between gap-3 shadow-xs">
          <div className="min-w-0 flex items-center gap-2">
            <MapPin className="h-4 w-4 text-emerald-600 shrink-0" />
            <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
              {activeCheckIn.cliente.nombre}
            </span>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-mono font-semibold border ${
              activeCheckIn.coincideUbicacion
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            {formatDistance(activeCheckIn.distanciaMetros)} ·{' '}
            {activeCheckIn.coincideUbicacion ? '<=200m' : '>200m'}
          </span>
        </div>
      )}

      {savedVisita && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-emerald-900 space-y-0.5">
            <p className="font-bold">Visita conservada y muestras descontadas en tiempo real.</p>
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

      {/* Pantalla limpia del Agente: sin selectores ni botones de ejemplo */}
      <div className="rounded-3xl bg-white border border-slate-200 px-4 py-8 sm:px-8 sm:py-10 shadow-xs flex flex-col items-center text-center space-y-6">
        <div className="flex flex-col items-center space-y-3">
          <button
            type="button"
            disabled={analyzing}
            onClick={recording ? stopRecording : startRecording}
            aria-label={recording ? 'Detener grabación' : 'Hablar con el Agente'}
            className={`h-24 w-24 rounded-full flex items-center justify-center text-white shadow-lg transition-all cursor-pointer disabled:opacity-60 ${
              recording
                ? 'bg-amber-500 hover:bg-amber-600 ring-8 ring-amber-500/20 scale-105'
                : 'bg-emerald-600 hover:bg-emerald-700 hover:scale-105 ring-8 ring-emerald-500/10'
            }`}
          >
            {analyzing ? (
              <Loader2 className="h-9 w-9 animate-spin" />
            ) : recording ? (
              <Square className="h-8 w-8 fill-current" />
            ) : (
              <AudioLines className="h-10 w-10" />
            )}
          </button>

          <p className="text-sm font-medium text-slate-700">
            {analyzing
              ? 'Pensando...'
              : recording
              ? `Escuchando... ${seconds}s (toca para enviar)`
              : 'Toca para conversar con el Agente'}
          </p>
        </div>

        {/* Hilo conversacional del Agente */}
        <div
          aria-live="polite"
          className="w-full max-w-xl max-h-64 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5 text-left"
        >
          {chatMessages.map((m, idx) => (
            <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <p
                className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs sm:text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-emerald-600 text-white rounded-br-md'
                    : 'bg-white border border-slate-200 text-slate-800 rounded-bl-md shadow-2xs'
                }`}
              >
                {m.text}
              </p>
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>

        {/* Barra de input tipo pill */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!notaTexto.trim() || analyzing) return
            void analyzeWithEdgeFunction({ textoSimulado: notaTexto.trim() }, false)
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
      </div>

      {/* Tarjeta editable en 1 toque para conservar la visita */}
      {extracted && (
        <div className="rounded-2xl bg-white border border-emerald-200 p-4 sm:p-6 space-y-5 shadow-sm">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileText className="h-4 w-4 text-emerald-600" />
                Visita lista para conservar
              </h3>
              {targetCliente && (
                <p className="text-xs text-slate-500 mt-0.5">
                  Cliente: <strong className="text-slate-800">{targetCliente.nombre}</strong>
                </p>
              )}
            </div>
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
              disabled={saving || !targetCliente}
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

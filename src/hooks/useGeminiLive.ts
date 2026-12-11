import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

export type LiveStatus = 'idle' | 'connecting' | 'listening' | 'error'

export interface LiveTurn {
  role: 'user' | 'model'
  text: string
}

interface StartOptions {
  voiceName: string
  cliente?: {
    nombre?: string
    tipo_cliente?: string
    especialidad_o_giro?: string
  } | null
}

const WS_BASE =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained'
const INPUT_RATE = 16000
const OUTPUT_RATE = 24000
const CONNECT_TIMEOUT_MS = 12000

// AudioWorklet: convierte Float32 del micrófono a PCM16 little-endian en bloques de ~100 ms
const WORKLET_SOURCE = `
class PcmCapture extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Int16Array(1600); this.len = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        const s = Math.max(-1, Math.min(1, ch[i]));
        this.buf[this.len++] = s < 0 ? s * 0x8000 : s * 0x7fff;
        if (this.len === this.buf.length) {
          this.port.postMessage(this.buf.buffer.slice(0));
          this.len = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('pcm-capture', PcmCapture);
`

function bytesToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

function base64ToPcmFloat(b64: string): Float32Array<ArrayBuffer> {
  const binary = atob(b64)
  const len = binary.length >> 1
  const out = new Float32Array(len)
  for (let i = 0; i < len; i++) {
    const lo = binary.charCodeAt(i * 2)
    const hi = binary.charCodeAt(i * 2 + 1)
    let v = (hi << 8) | lo
    if (v >= 0x8000) v -= 0x10000
    out[i] = v / 0x8000
  }
  return out
}

export function useGeminiLive() {
  const [status, setStatus] = useState<LiveStatus>('idle')
  const [speaking, setSpeaking] = useState(false)
  const [turns, setTurns] = useState<LiveTurn[]>([])
  const [error, setError] = useState<string | null>(null)

  const wsRef = useRef<WebSocket | null>(null)
  const micStreamRef = useRef<MediaStream | null>(null)
  const inCtxRef = useRef<AudioContext | null>(null)
  const outCtxRef = useRef<AudioContext | null>(null)
  const nextPlayTimeRef = useRef(0)
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set())
  const userTranscriptRef = useRef('')
  const turnsRef = useRef<LiveTurn[]>([])

  const appendTurn = useCallback((role: LiveTurn['role'], text: string) => {
    if (!text) return
    const list = turnsRef.current
    const last = list[list.length - 1]
    if (last && last.role === role) {
      list[list.length - 1] = { role, text: last.text + text }
    } else {
      list.push({ role, text })
    }
    turnsRef.current = list
    setTurns([...list])
  }, [])

  const stopPlayback = useCallback(() => {
    for (const src of sourcesRef.current) {
      try {
        src.stop()
      } catch {
        // ya detenido
      }
    }
    sourcesRef.current.clear()
    nextPlayTimeRef.current = 0
    setSpeaking(false)
  }, [])

  const playChunk = useCallback((b64: string) => {
    const ctx = outCtxRef.current
    if (!ctx) return
    const samples = base64ToPcmFloat(b64)
    if (samples.length === 0) return
    const buffer = ctx.createBuffer(1, samples.length, OUTPUT_RATE)
    buffer.copyToChannel(samples, 0)
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.connect(ctx.destination)
    const startAt = Math.max(ctx.currentTime + 0.02, nextPlayTimeRef.current)
    src.start(startAt)
    nextPlayTimeRef.current = startAt + buffer.duration
    sourcesRef.current.add(src)
    setSpeaking(true)
    src.onended = () => {
      sourcesRef.current.delete(src)
      if (sourcesRef.current.size === 0) setSpeaking(false)
    }
  }, [])

  const teardown = useCallback(() => {
    const ws = wsRef.current
    wsRef.current = null
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.onclose = null
      ws.close()
    }
    micStreamRef.current?.getTracks().forEach((t) => t.stop())
    micStreamRef.current = null
    stopPlayback()
    void inCtxRef.current?.close().catch(() => undefined)
    void outCtxRef.current?.close().catch(() => undefined)
    inCtxRef.current = null
    outCtxRef.current = null
  }, [stopPlayback])

  const startMic = useCallback(async (ws: WebSocket) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
    micStreamRef.current = stream
    const ctx = new AudioContext({ sampleRate: INPUT_RATE })
    inCtxRef.current = ctx
    const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'application/javascript' }))
    try {
      await ctx.audioWorklet.addModule(url)
    } finally {
      URL.revokeObjectURL(url)
    }
    const source = ctx.createMediaStreamSource(stream)
    const node = new AudioWorkletNode(ctx, 'pcm-capture')
    node.port.onmessage = (ev: MessageEvent<ArrayBuffer>) => {
      if (ws.readyState !== WebSocket.OPEN) return
      ws.send(
        JSON.stringify({
          realtimeInput: {
            audio: { data: bytesToBase64(ev.data), mimeType: `audio/pcm;rate=${INPUT_RATE}` },
          },
        })
      )
    }
    source.connect(node)
    // El nodo debe estar conectado al grafo para que procese; sale a un destino silencioso
    const mute = ctx.createGain()
    mute.gain.value = 0
    node.connect(mute).connect(ctx.destination)
  }, [])

  const start = useCallback(
    async ({ voiceName, cliente }: StartOptions): Promise<boolean> => {
      teardown()
      setError(null)
      setTurns([])
      turnsRef.current = []
      userTranscriptRef.current = ''
      setStatus('connecting')

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Tu navegador no permite usar el micrófono.')
        }
        // Crear el contexto de salida dentro del gesto del usuario (requisito de autoplay)
        outCtxRef.current = new AudioContext({ sampleRate: OUTPUT_RATE })

        const { data, error: fnError } = await supabase.functions.invoke('gemini-live-token', {
          body: { voiceName, cliente: cliente ?? undefined },
        })
        if (fnError) throw new Error(fnError.message)
        if (data?.error) throw new Error(String(data.error))
        const token = data?.token as string | undefined
        const model = (data?.model as string | undefined) ?? 'gemini-4-live'
        if (!token) throw new Error('No se recibió token de Gemini Live.')

        const ws = new WebSocket(`${WS_BASE}?access_token=${encodeURIComponent(token)}`)
        wsRef.current = ws

        await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(
            () => reject(new Error('Tiempo de espera agotado al conectar con Gemini Live.')),
            CONNECT_TIMEOUT_MS
          )

          ws.onopen = () => {
            ws.send(JSON.stringify({ setup: { model: `models/${model}` } }))
          }

          ws.onerror = () => {
            window.clearTimeout(timer)
            reject(new Error('No se pudo abrir la conexión con Gemini Live (WebSocket bloqueado o sin red).'))
          }

          ws.onclose = (ev) => {
            window.clearTimeout(timer)
            reject(new Error(`Gemini Live cerró la conexión (${ev.code}${ev.reason ? `: ${ev.reason}` : ''}).`))
          }

          ws.onmessage = async (ev) => {
            const raw = typeof ev.data === 'string' ? ev.data : await (ev.data as Blob).text()
            let msg: Record<string, any>
            try {
              msg = JSON.parse(raw)
            } catch {
              return
            }

            if (msg.setupComplete) {
              window.clearTimeout(timer)
              resolve()
              return
            }

            const sc = msg.serverContent
            if (!sc) return
            if (sc.interrupted) stopPlayback()
            for (const part of sc.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) playChunk(part.inlineData.data)
            }
            if (sc.inputTranscription?.text) {
              userTranscriptRef.current += sc.inputTranscription.text
              appendTurn('user', sc.inputTranscription.text)
            }
            if (sc.outputTranscription?.text) {
              appendTurn('model', sc.outputTranscription.text)
            }
          }
        })

        // Conectado: los errores posteriores pasan a estado de error sin rechazar promesas
        ws.onclose = (ev) => {
          if (wsRef.current !== ws) return
          setError(`La sesión en vivo terminó (${ev.code}${ev.reason ? `: ${ev.reason}` : ''}).`)
          setStatus('error')
          teardown()
        }
        ws.onerror = null

        await startMic(ws)
        setStatus('listening')
        // Saludo inicial para que Vera abra la conversación
        ws.send(JSON.stringify({ realtimeInput: { text: 'Hola Vera, voy a registrar mi visita.' } }))
        return true
      } catch (err) {
        teardown()
        setError(err instanceof Error ? err.message : 'No se pudo iniciar Gemini Live.')
        setStatus('error')
        return false
      }
    },
    [appendTurn, playChunk, startMic, stopPlayback, teardown]
  )

  /** Termina la sesión y devuelve lo que dijo el representante (para estructurar la visita). */
  const stop = useCallback((): string => {
    teardown()
    setStatus('idle')
    return userTranscriptRef.current.trim()
  }, [teardown])

  const sendText = useCallback(
    (text: string) => {
      const ws = wsRef.current
      if (!ws || ws.readyState !== WebSocket.OPEN || !text.trim()) return false
      userTranscriptRef.current += ` ${text.trim()}`
      appendTurn('user', text.trim())
      ws.send(JSON.stringify({ realtimeInput: { text: text.trim() } }))
      return true
    },
    [appendTurn]
  )

  useEffect(() => teardown, [teardown])

  return { status, speaking, turns, error, start, stop, sendText }
}

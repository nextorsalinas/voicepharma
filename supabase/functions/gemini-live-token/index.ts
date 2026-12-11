import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

// Emite un token efímero de un solo uso para Gemini Live (BidiGenerateContent).
// La llave GEMINI_API_KEY nunca sale del servidor: el navegador sólo recibe el token,
// que además viene "bloqueado" con modelo, voz e instrucciones fijados aquí.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const LIVE_MODEL = Deno.env.get('GEMINI_LIVE_MODEL') ?? 'gemini-4-live'
const ALLOWED_VOICES = new Set(['Zephyr', 'Aoede', 'Kore', 'Puck', 'Charon'])
const DEFAULT_VOICE = 'Zephyr'

interface RequestBody {
  voiceName?: string
  cliente?: {
    nombre?: string
    tipo_cliente?: string
    especialidad_o_giro?: string
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY')
    if (!geminiApiKey) {
      return json({ error: 'Falta GEMINI_API_KEY en Supabase Secrets.' }, 500)
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } }
    )

    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData.user) {
      return json({ error: 'Sesión inválida. Vuelve a iniciar sesión.' }, 401)
    }

    const body = ((await req.json().catch(() => ({}))) ?? {}) as RequestBody
    const voiceName =
      body.voiceName && ALLOWED_VOICES.has(body.voiceName) ? body.voiceName : DEFAULT_VOICE

    const [{ data: perfil }, { data: productos }] = await Promise.all([
      supabase
        .from('perfiles')
        .select('nombre_completo, zona')
        .eq('id', userData.user.id)
        .maybeSingle(),
      supabase
        .from('productos')
        .select('nombre, categoria, presentacion, argumento_clave')
        .eq('activo', true)
        .order('nombre'),
    ])

    const catalogo = (productos ?? [])
      .map(
        (p) =>
          `- ${p.nombre} (${p.categoria}, ${p.presentacion}): ${p.argumento_clave ?? 'sin argumento registrado'}`
      )
      .join('\n')

    const cliente = body.cliente
    const clienteTexto = cliente?.nombre
      ? `El representante está en visita con: ${cliente.nombre} (${cliente.tipo_cliente ?? 'cliente'}, ${cliente.especialidad_o_giro ?? 'sin especialidad'}).`
      : 'No hay un cliente seleccionado todavía.'

    const systemInstruction = `Eres Vera, la copiloto de voz de VoicePharma para representantes médicos en campo en México.
Hablas con ${perfil?.nombre_completo ?? 'el representante'}${perfil?.zona ? ` (zona ${perfil.zona})` : ''}.
${clienteTexto}

Tu objetivo: ayudar a registrar la visita conversando de forma natural y breve (1-2 frases por turno), en español de México.
- Pregunta, si falta, qué productos presentó, cuántas muestras dejó de cada uno, nivel de interés, objeciones, estado de anaquel (en farmacias) y el próximo paso con fecha.
- Cuando tengas lo esencial, resume la visita en una frase y dile que toque "Terminar" para generar la tarjeta y confirmarla en un toque.
- Si te preguntan por un producto, usa SOLO este catálogo oficial; si no está, dilo claramente y no inventes:
${catalogo}`

    const now = Date.now()
    const tokenResp = await fetch('https://generativelanguage.googleapis.com/v1alpha/auth_tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiApiKey },
      body: JSON.stringify({
        uses: 1,
        expireTime: new Date(now + 30 * 60 * 1000).toISOString(),
        newSessionExpireTime: new Date(now + 5 * 60 * 1000).toISOString(),
        bidiGenerateContentSetup: {
          model: `models/${LIVE_MODEL}`,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              languageCode: 'es-US',
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
          },
          systemInstruction: { parts: [{ text: systemInstruction }] },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
      }),
    })

    if (!tokenResp.ok) {
      return json(
        { error: `No se pudo crear el token de Gemini Live (${tokenResp.status}): ${await tokenResp.text()}` },
        502
      )
    }

    const token = await tokenResp.json()
    return json({ token: token.name, model: LIVE_MODEL, voiceName })
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Error interno en gemini-live-token' }, 500)
  }
})

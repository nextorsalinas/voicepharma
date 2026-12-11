import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface RequestBody {
  audioBase64?: string
  mimeType?: string
  textoSimulado?: string
  cliente?: {
    id?: string
    nombre?: string
    tipo_cliente?: string
    especialidad_o_giro?: string
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY')
    if (!geminiApiKey) {
      return new Response(
        JSON.stringify({
          error:
            'Falta GEMINI_API_KEY en Supabase Secrets. Configúrala en Edge Function Secrets.',
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const authHeader = req.headers.get('Authorization') ?? ''

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: productos, error: prodError } = await supabase
      .from('productos')
      .select('id, sku, nombre, categoria, presentacion')
      .eq('activo', true)
      .order('nombre')

    if (prodError) {
      return new Response(
        JSON.stringify({ error: `Error al consultar productos: ${prodError.message}` }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const body = (await req.json()) as RequestBody
    const { audioBase64, mimeType, textoSimulado, cliente } = body

    if (!audioBase64 && !textoSimulado) {
      return new Response(
        JSON.stringify({ error: 'Debes enviar audioBase64 o textoSimulado.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const catalogoTexto = (productos ?? [])
      .map(
        (p) =>
          `- id="${p.id}" | sku="${p.sku}" | nombre="${p.nombre}" | categoria="${p.categoria}" | presentacion="${p.presentacion}"`
      )
      .join('\n')

    const fechaHoy = new Date().toISOString()
    const clienteInfo = cliente
      ? `Cliente actual: nombre="${cliente.nombre ?? ''}", tipo="${cliente.tipo_cliente ?? ''}", especialidad/giro="${cliente.especialidad_o_giro ?? ''}".`
      : 'No se especificó cliente previo.'

    const systemPrompt = `Eres el asistente de extracción Voice-to-CRM de Voicepharma CRM.
Fecha actual ISO: ${fechaHoy}
${clienteInfo}

Catálogo OFICIAL de productos activos (20 productos). SOLO puedes usar estos UUIDs en "producto_id". Si se menciona un producto que NO está en este catálogo, NO lo incluyas o deja producto_id en null (NUNCA inventes un UUID):
${catalogoTexto}

Analiza el audio o texto de la visita de campo y devuelve EXCLUSIVAMENTE un objeto JSON válido con esta estructura exacta:
{
  "transcripcion_audio": "string con la transcripción literal en español",
  "tipo_interaccion": "promocion_medica" | "auditoria_farmacia" | "mixta",
  "estatus_visita": "realizada" | "fallida" | "reprogramada",
  "nivel_interes": "alto" | "medio" | "bajo" | "n/a",
  "objecion_detectada": "string o null",
  "productos": [
    {
      "producto_id": "UUID exacto del catálogo o null si no existe en el catálogo",
      "nombre_detectado": "string",
      "se_promociono": boolean,
      "muestras_entregadas": number,
      "estatus_anaquel": "en_stock" | "stock_bajo" | "agotado" | "no_aplica",
      "ubicacion_exhibicion": "string o null",
      "sugerido_resurtido": number
    }
  ],
  "proximo_paso": {
    "accion": "string",
    "fecha_iso": "string ISO 8601 o null"
  },
  "resumen_ejecutivo": "string breve y accionable en 1-2 frases"
}`

    const parts: Array<Record<string, unknown>> = [{ text: systemPrompt }]

    if (audioBase64) {
      parts.push({
        inline_data: {
          mime_type: mimeType || 'audio/webm',
          data: audioBase64,
        },
      })
      parts.push({
        text: 'Transcribe este audio de visita médica/farmacia y extrae el JSON estructurado.',
      })
    } else if (textoSimulado) {
      parts.push({
        text: `Nota de voz del representante:\n"${textoSimulado}"\n\nExtrae el JSON estructurado.`,
      })
    }

    // gemini-2.5-flash ya no está disponible para llaves nuevas: usamos 3.5 Flash-Lite (rápido)
    // con respaldo automático a 3.5 Flash si el primero falla o está saturado.
    const preferred = Deno.env.get('GEMINI_MODEL')
    const models = [preferred, 'gemini-3.5-flash-lite', 'gemini-3.5-flash'].filter(
      (m, i, arr): m is string => Boolean(m) && arr.indexOf(m) === i
    )

    let geminiResp: Response | null = null
    let lastError = ''
    for (const model of models) {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiApiKey },
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.1,
            },
          }),
        }
      )
      if (resp.ok) {
        geminiResp = resp
        break
      }
      lastError = `${model} (${resp.status}): ${await resp.text()}`
      // Errores del request (400) no se arreglan cambiando de modelo
      if (resp.status === 400) break
    }

    if (!geminiResp) {
      return new Response(
        JSON.stringify({ error: `Error Gemini v1beta ${lastError}` }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const geminiJson = await geminiResp.json()
    const rawText =
      (geminiJson?.candidates?.[0]?.content?.parts ?? [])
        .filter((p: { text?: string; thought?: boolean }) => p.text && !p.thought)
        .map((p: { text: string }) => p.text)
        .join('') || '{}'
    const parsed = JSON.parse(rawText)

    // Guardrail anti-alucinación: filtrar producto_id que no existan en el catálogo real
    const validIds = new Set((productos ?? []).map((p) => p.id))
    if (Array.isArray(parsed.productos)) {
      parsed.productos = parsed.productos.map((item: Record<string, unknown>) => ({
        ...item,
        producto_id:
          typeof item.producto_id === 'string' && validIds.has(item.producto_id)
            ? item.producto_id
            : null,
      }))
    } else {
      parsed.productos = []
    }

    return new Response(JSON.stringify(parsed), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Error interno en voice-to-crm',
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})

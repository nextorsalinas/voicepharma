export type RolUsuario =
  | 'representante'
  | 'gerente'
  | 'gerente_regional'
  | 'gerente_distrital'

export type TipoCliente = 'medico' | 'nutriologo' | 'farmacia'
export type SegmentoCliente = 'A' | 'B' | 'C'
export type EstatusVisita = 'realizada' | 'fallida' | 'reprogramada'
export type TipoInteraccion = 'promocion_medica' | 'auditoria_farmacia' | 'mixta'
export type NivelInteres = 'alto' | 'medio' | 'bajo' | 'n/a'
export type EstatusAnaquel = 'en_stock' | 'stock_bajo' | 'agotado' | 'no_aplica'

export interface Perfil {
  id: string
  codigo: string | null
  nombre_completo: string
  telefono: string | null
  correo: string | null
  rol: RolUsuario
  zona: string | null
  inicio_ruta_direccion: string | null
  inicio_ruta_lat: number | null
  inicio_ruta_lng: number | null
  dias_habiles_mes: number
  meta_diaria_medicos: number
  meta_diaria_farmacias: number
  meta_diaria_nutriologos: number
}

export interface Producto {
  id: string
  sku: string
  nombre: string
  categoria: string
  presentacion: string
  argumento_clave: string | null
  activo: boolean
}

export interface Cliente {
  id: string
  tipo_cliente: TipoCliente
  nombre: string
  especialidad_o_giro: string
  segmento: SegmentoCliente
  direccion: string | null
  telefono: string | null
  correo: string | null
  lat: number | null
  lng: number | null
  representante_id: string | null
  zona: string | null
}

export interface InventarioMuestra {
  id: string
  usuario_id: string
  producto_id: string
  cantidad_disponible: number
  actualizado_en: string
  productos?: Producto
}

export interface Visita {
  id: string
  usuario_id: string
  cliente_id: string
  fecha_checkin: string
  fecha_checkout: string | null
  lat_checkin: number | null
  lng_checkin: number | null
  distancia_metros: number | null
  coincide_ubicacion: boolean | null
  estatus: EstatusVisita
  tipo_interaccion: TipoInteraccion | null
  nivel_interes: NivelInteres
  objecion_detectada: string | null
  proximo_paso: string | null
  fecha_proximo_paso: string | null
  transcripcion_audio: string | null
  resumen_ejecutivo: string | null
  datos_extraidos_json: unknown
}

export interface DetalleVisitaProducto {
  id: string
  visita_id: string
  producto_id: string
  se_promociono: boolean
  muestras_entregadas: number
  estatus_anaquel: EstatusAnaquel
  ubicacion_exhibicion: string | null
  sugerido_resurtido: number
}

export interface AvanceMetasRepresentante {
  usuario_id: string
  nombre_completo: string
  zona: string | null
  dias_habiles_mes: number
  meta_mes_medicos: number
  meta_mes_farmacias: number
  meta_mes_nutriologos: number
  meta_mes_total: number
  realizadas_medicos: number
  realizadas_farmacias: number
  realizadas_nutriologos: number
}

export type AppTab = 'ruta' | 'voz' | 'clientes' | 'metas' | 'maleta'

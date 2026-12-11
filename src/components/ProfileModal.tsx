import { useState, type FormEvent } from 'react'
import { Crosshair, Loader2, LogOut, MapPin, Save, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Perfil } from '../types/database'

interface ProfileModalProps {
  perfil: Perfil
  onClose: () => void
  onUpdated: (perfil: Perfil) => void
  onSignOut: () => Promise<void>
}

export function ProfileModal({ perfil, onClose, onUpdated, onSignOut }: ProfileModalProps) {
  const [nombreCompleto, setNombreCompleto] = useState(perfil.nombre_completo ?? '')
  const [telefono, setTelefono] = useState(perfil.telefono ?? '')
  const [correo, setCorreo] = useState(perfil.correo ?? '')
  const [zona, setZona] = useState(perfil.zona ?? '')
  const [inicioRutaDireccion, setInicioRutaDireccion] = useState(
    perfil.inicio_ruta_direccion ?? ''
  )
  const [inicioRutaLat, setInicioRutaLat] = useState(
    perfil.inicio_ruta_lat != null ? String(perfil.inicio_ruta_lat) : ''
  )
  const [inicioRutaLng, setInicioRutaLng] = useState(
    perfil.inicio_ruta_lng != null ? String(perfil.inicio_ruta_lng) : ''
  )
  const [saving, setSaving] = useState(false)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  function handleUseCurrentGps() {
    if (!navigator.geolocation) {
      setError('Tu navegador no soporta geolocalización.')
      return
    }
    setError(null)
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setInicioRutaLat(pos.coords.latitude.toFixed(6))
        setInicioRutaLng(pos.coords.longitude.toFixed(6))
        setLocating(false)
      },
      (geoErr) => {
        setError(`No se pudo obtener el GPS: ${geoErr.message}`)
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    setSaving(true)

    const parsedLat = inicioRutaLat.trim() === '' ? null : Number(inicioRutaLat)
    const parsedLng = inicioRutaLng.trim() === '' ? null : Number(inicioRutaLng)

    if (
      (parsedLat !== null && Number.isNaN(parsedLat)) ||
      (parsedLng !== null && Number.isNaN(parsedLng))
    ) {
      setError('Las coordenadas de latitud/longitud deben ser números válidos.')
      setSaving(false)
      return
    }

    const payload = {
      nombre_completo: nombreCompleto.trim(),
      telefono: telefono.trim() || null,
      correo: correo.trim() || null,
      zona: zona.trim() || null,
      inicio_ruta_direccion: inicioRutaDireccion.trim() || null,
      inicio_ruta_lat: parsedLat,
      inicio_ruta_lng: parsedLng,
    }

    const { data, error: updateError } = await supabase
      .from('perfiles')
      .update(payload)
      .eq('id', perfil.id)
      .select(
        'id, codigo, nombre_completo, telefono, correo, rol, zona, inicio_ruta_direccion, inicio_ruta_lat, inicio_ruta_lng, dias_habiles_mes, meta_diaria_medicos, meta_diaria_farmacias, meta_diaria_nutriologos'
      )
      .single()

    setSaving(false)

    if (updateError) {
      setError(updateError.message)
      return
    }

    if (data) {
      onUpdated(data as Perfil)
      setSuccess('Perfil actualizado correctamente.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-bold text-slate-900">Perfil del Representante</h2>
            <p className="text-xs text-slate-500 font-mono">
              {perfil.codigo ?? 'SIN CÓDIGO'} · {perfil.rol}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800">
              {error}
            </div>
          )}
          {success && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800">
              {success}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nombre completo
              </label>
              <input
                type="text"
                required
                value={nombreCompleto}
                onChange={(e) => setNombreCompleto(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:bg-white focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Teléfono</label>
              <input
                type="text"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:bg-white focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Correo</label>
              <input
                type="email"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:bg-white focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Zona asignada</label>
              <input
                type="text"
                value={zona}
                onChange={(e) => setZona(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:bg-white focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-emerald-600" />
                Punto de inicio de ruta
              </span>
              <button
                type="button"
                onClick={handleUseCurrentGps}
                disabled={locating}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-700 hover:bg-emerald-50 px-2.5 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-60"
              >
                {locating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Crosshair className="h-3.5 w-3.5" />
                )}
                Usar mi ubicación GPS actual
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Dirección de inicio
              </label>
              <input
                type="text"
                value={inicioRutaDireccion}
                onChange={(e) => setInicioRutaDireccion(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Latitud</label>
                <input
                  type="text"
                  value={inicioRutaLat}
                  onChange={(e) => setInicioRutaLat(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Longitud</label>
                <input
                  type="text"
                  value={inicioRutaLng}
                  onChange={(e) => setInicioRutaLng(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-200 gap-3">
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 px-3.5 py-2 text-xs sm:text-sm font-medium cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              Cerrar sesión
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Guardar cambios
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

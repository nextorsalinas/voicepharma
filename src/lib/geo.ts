import type { Cliente, Perfil } from '../types/database'

const EARTH_RADIUS_M = 6371000

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2)
  const c = 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))))
  return Math.round(EARTH_RADIUS_M * c * 100) / 100
}

export function formatDistance(meters: number | null): string {
  if (meters === null) return 'Sin GPS'
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(1)} km`
}

/**
 * Selecciona las paradas del día (por defecto 5 médicos, 5 farmacias, 2 nutriólogos)
 * priorizando cercanía al punto de inicio del representante y ordena la trayectoria
 * mediante vecino más cercano (nearest-neighbor).
 */
export function buildDailyRoute(clientes: Cliente[], perfil: Perfil): Cliente[] {
  const startLat = perfil.inicio_ruta_lat ?? 19.4232
  const startLng = perfil.inicio_ruta_lng ?? -99.1631

  const quotaMed = perfil.meta_diaria_medicos || 5
  const quotaFarm = perfil.meta_diaria_farmacias || 5
  const quotaNut = perfil.meta_diaria_nutriologos || 2

  const distFromStart = (c: Cliente) =>
    c.lat != null && c.lng != null
      ? haversineMeters(startLat, startLng, c.lat, c.lng)
      : Number.MAX_SAFE_INTEGER

  const pickNearest = (tipo: Cliente['tipo_cliente'], count: number) =>
    clientes
      .filter((c) => c.tipo_cliente === tipo)
      .sort((a, b) => distFromStart(a) - distFromStart(b))
      .slice(0, count)

  const pool = [
    ...pickNearest('medico', quotaMed),
    ...pickNearest('farmacia', quotaFarm),
    ...pickNearest('nutriologo', quotaNut),
  ]

  // Ordenar por vecino más cercano desde inicio de ruta
  const ordered: Cliente[] = []
  const remaining = [...pool]
  let curLat = startLat
  let curLng = startLng

  while (remaining.length > 0) {
    let bestIdx = 0
    let bestDist = Number.MAX_SAFE_INTEGER

    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i]
      const d =
        candidate.lat != null && candidate.lng != null
          ? haversineMeters(curLat, curLng, candidate.lat, candidate.lng)
          : Number.MAX_SAFE_INTEGER
      if (d < bestDist) {
        bestDist = d
        bestIdx = i
      }
    }

    const [nextStop] = remaining.splice(bestIdx, 1)
    ordered.push(nextStop)
    if (nextStop.lat != null && nextStop.lng != null) {
      curLat = nextStop.lat
      curLng = nextStop.lng
    }
  }

  return ordered
}

export function offsetCoordinates(
  lat: number,
  lng: number,
  metersNorth: number,
  metersEast: number
): { lat: number; lng: number } {
  const dLat = metersNorth / 111320
  const dLng = metersEast / (111320 * Math.cos((lat * Math.PI) / 180))
  return {
    lat: Number((lat + dLat).toFixed(6)),
    lng: Number((lng + dLng).toFixed(6)),
  }
}

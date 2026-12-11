import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Cliente } from '../types/database'

interface RouteMapProps {
  startLat: number
  startLng: number
  startLabel: string
  stops: Cliente[]
  visitedIds: Set<string>
  nextStopId: string | null
  selectedId: string | null
  onSelectStop: (id: string) => void
}

export function RouteMap({
  startLat,
  startLng,
  startLabel,
  stops,
  visitedIds,
  nextStopId,
  selectedId,
  onSelectStop,
}: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerGroupRef = useRef<L.LayerGroup | null>(null)
  const hasFittedRef = useRef(false)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: [startLat, startLng],
      zoom: 13,
      zoomControl: true,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map)

    layerGroupRef.current = L.layerGroup().addTo(map)
    mapRef.current = map

    return () => {
      map.remove()
      mapRef.current = null
      layerGroupRef.current = null
      hasFittedRef.current = false
    }
  }, [startLat, startLng])

  useEffect(() => {
    const map = mapRef.current
    const group = layerGroupRef.current
    if (!map || !group) return

    group.clearLayers()

    const pathPoints: L.LatLngExpression[] = [[startLat, startLng]]

    // Pin Inicio de Ruta
    const startIcon = L.divIcon({
      className: '',
      html: `<div style="width:30px;height:30px;border-radius:9999px;background:#0f172a;color:#fff;border:2.5px solid #fff;box-shadow:0 2px 8px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:11px;font-family:Poppins,sans-serif;">IN</div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    })

    L.marker([startLat, startLng], { icon: startIcon })
      .bindPopup(
        `<div style="font-family:Poppins,sans-serif;font-size:12px;"><strong>Inicio de Ruta</strong><br/>${startLabel}</div>`
      )
      .addTo(group)

    stops.forEach((stop, index) => {
      if (stop.lat == null || stop.lng == null) return

      const latLng: L.LatLngExpression = [stop.lat, stop.lng]
      pathPoints.push(latLng)

      const isVisited = visitedIds.has(stop.id)
      const isNext = stop.id === nextStopId && !isVisited
      const isSelected = stop.id === selectedId

      const bg = isVisited ? '#16a34a' : isNext ? '#059669' : '#64748b'
      const border = isSelected ? '#0f172a' : '#ffffff'
      const scale = isSelected ? 'transform:scale(1.18);' : ''
      const ring = isNext
        ? 'box-shadow:0 0 0 4px rgba(5,150,105,0.28),0 2px 6px rgba(15,23,42,0.3);'
        : 'box-shadow:0 2px 6px rgba(15,23,42,0.28);'

      const icon = L.divIcon({
        className: '',
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:${bg};color:#fff;border:2.5px solid ${border};${ring}${scale}display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;font-family:'JetBrains Mono',monospace;cursor:pointer;transition:transform 0.15s;">${
          index + 1
        }</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      })

      const marker = L.marker(latLng, { icon })
      marker.on('click', () => onSelectStop(stop.id))
      marker.bindTooltip(
        `${index + 1}. ${stop.nombre} (${isVisited ? 'Visitado' : isNext ? 'Siguiente' : 'Pendiente'})`,
        { direction: 'top', offset: [0, -12] }
      )
      marker.addTo(group)
    })

    if (pathPoints.length > 1) {
      L.polyline(pathPoints, {
        color: '#059669',
        weight: 3,
        opacity: 0.75,
        dashArray: '6 6',
      }).addTo(group)
    }

    if (!hasFittedRef.current && pathPoints.length > 0) {
      const bounds = L.latLngBounds(pathPoints)
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 })
      hasFittedRef.current = true
    }
  }, [startLat, startLng, startLabel, stops, visitedIds, nextStopId, selectedId, onSelectStop])

  return (
    <div className="relative w-full h-full min-h-[240px]">
      <div ref={containerRef} className="w-full h-full z-10" />
      {/* Leyenda compacta */}
      <div className="absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-2.5 rounded-xl bg-white/95 backdrop-blur-xs border border-slate-200 px-3 py-1.5 text-[11px] font-medium text-slate-700 shadow-sm">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-900" />
          Inicio
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
          Siguiente
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-green-600" />
          Visitado
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
          Pendiente
        </span>
      </div>
    </div>
  )
}

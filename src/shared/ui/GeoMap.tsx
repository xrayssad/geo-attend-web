import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { useEffect } from 'react'
import { Circle, CircleMarker, MapContainer, Marker, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import type { Office } from '@/lib/types'

export interface MapPin {
  id: string
  lat: number
  lng: number
  color: string
  label: string
  detail?: string
}

const meIcon = L.divIcon({ className: '', html: '<div class="me-dot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] })

/** Zooms to show every office, the user's position and the pins (once per change of `fitKey`). */
function FitBounds({ points, fitKey }: { points: [number, number][]; fitKey: string }) {
  const map = useMap()
  useEffect(() => {
    if (!points.length) return
    if (points.length === 1) map.setView(points[0], 17)
    else map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 18 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey])
  return null
}

function ClickHandler({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: e => onClick(e.latlng.lat, e.latlng.lng) })
  return null
}

export function GeoMap({
  offices = [],
  me,
  pins = [],
  highlightOfficeId,
  onMapClick,
  className = '',
  fitKey,
}: {
  offices?: Office[]
  me?: { lat: number; lng: number; accuracy: number } | null
  pins?: MapPin[]
  highlightOfficeId?: string | null
  onMapClick?: (lat: number, lng: number) => void
  className?: string
  /** Change to re-fit the view; defaults to a key built from the offices and whether a position is known. */
  fitKey?: string
}) {
  const points: [number, number][] = [
    ...offices.map(o => [o.latitude, o.longitude] as [number, number]),
    ...(me ? [[me.lat, me.lng] as [number, number]] : []),
    ...pins.map(p => [p.lat, p.lng] as [number, number]),
  ]
  const key = fitKey ?? `${offices.map(o => `${o.id}:${o.latitude}:${o.longitude}:${o.radius}`).join('|')}|${me ? 'me' : ''}`
  const center: [number, number] = points[0] ?? [-6.7924, 39.2083] // Dar es Salaam

  return (
    <div className={`map ${className}`}>
      <MapContainer center={center} zoom={15} maxZoom={19} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url={import.meta.env.VITE_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'}
          className="dark-tiles"
          maxZoom={19}
        />
        {offices.map(o => {
          const hi = o.id === highlightOfficeId
          const color = !o.active ? '#5a8080' : hi ? '#2ee59d' : '#1de9b6'
          return (
            <Circle
              key={o.id}
              center={[o.latitude, o.longitude]}
              radius={o.radius}
              pathOptions={{ color, weight: hi ? 2.5 : 1.5, fillColor: color, fillOpacity: hi ? 0.18 : 0.1, dashArray: o.active ? undefined : '6 6' }}
            >
              <Tooltip direction="top" sticky>
                <strong>{o.name}</strong> · {Math.round(o.radius)} m radius{o.active ? '' : ' (inactive)'}
              </Tooltip>
            </Circle>
          )
        })}
        {me && (
          <>
            <Circle
              center={[me.lat, me.lng]}
              radius={me.accuracy}
              pathOptions={{ color: '#6cb6ff', weight: 1, fillColor: '#6cb6ff', fillOpacity: 0.12 }}
            />
            <Marker position={[me.lat, me.lng]} icon={meIcon}>
              <Tooltip direction="top" offset={[0, -8]}>
                You (±{Math.round(me.accuracy)} m)
              </Tooltip>
            </Marker>
          </>
        )}
        {pins.map(p => (
          <CircleMarker
            key={p.id}
            center={[p.lat, p.lng]}
            radius={7}
            pathOptions={{ color: '#0b1a1a', weight: 2, fillColor: p.color, fillOpacity: 1 }}
          >
            <Popup>
              <strong>{p.label}</strong>
              {p.detail && <div className="muted">{p.detail}</div>}
            </Popup>
          </CircleMarker>
        ))}
        <FitBounds points={points} fitKey={key} />
        {onMapClick && <ClickHandler onClick={onMapClick} />}
      </MapContainer>
    </div>
  )
}

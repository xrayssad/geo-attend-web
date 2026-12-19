import type { Office } from './types'

export interface Fix {
  latitude: number
  longitude: number
  accuracy: number
  timestamp: number
}

/** How old a cached reading may be and still be used for a check-in. */
const RECENT_MS = 30000

export class GeoError extends Error {
  constructor(public kind: 'UNSUPPORTED' | 'INSECURE' | 'DENIED' | 'UNAVAILABLE' | 'TIMEOUT', message: string) {
    super(message)
  }
}

/**
 * Watches the GPS for up to `maxWaitMs` and resolves with the most accurate fix.
 * Resolves early once a fix is at least as good as `goodEnough` metres.
 * A single getCurrentPosition often returns a coarse network fix first; watching
 * for a few seconds gives the GPS time to settle.
 */
export function bestFix(
  opts: {
    goodEnough?: number
    maxWaitMs?: number
    onProgress?: (f: Fix) => void
    seed?: Fix | null
    /** Also accept a network/cached reading (up to 10 min old): fine for placing a demo office, not for check-in. */
    allowCoarse?: boolean
  } = {},
): Promise<Fix> {
  const { goodEnough = 25, maxWaitMs = 15000, onProgress, seed, allowCoarse = false } = opts
  // A fix from the live preview that is fresh and good enough is used as is:
  // many browsers send no new position to a second watcher while the device is still.
  const fresh = seed && Date.now() - seed.timestamp < RECENT_MS ? seed : null
  if (fresh && fresh.accuracy <= goodEnough) return Promise.resolve(fresh)
  return new Promise((resolve, reject) => {
    if (!window.isSecureContext) {
      reject(new GeoError('INSECURE', 'Location needs a secure connection (HTTPS). Open the app over https://.'))
      return
    }
    if (!('geolocation' in navigator)) {
      reject(new GeoError('UNSUPPORTED', 'This browser cannot share its location.'))
      return
    }

    let best: Fix | null = fresh
    let done = false
    const finish = (fn: () => void) => {
      if (done) return
      done = true
      navigator.geolocation.clearWatch(watchId)
      clearTimeout(timer)
      fn()
    }

    const onPos = (pos: GeolocationPosition) => {
        const fix: Fix = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp,
        }
        if (!best || fix.accuracy < best.accuracy) best = fix
        onProgress?.(best)
        if (best.accuracy <= goodEnough) finish(() => resolve(best!))
    }
    const onErr = (err: GeolocationPositionError) => {
        if (err.code === err.PERMISSION_DENIED) {
          finish(() =>
            reject(new GeoError('DENIED', 'Location permission is blocked. Allow location for this site in your browser settings, then try again.')),
          )
        } else if (!best && err.code === err.POSITION_UNAVAILABLE) {
          finish(() => reject(new GeoError('UNAVAILABLE', 'Your location is unavailable. Turn on GPS / location services and try again.')))
        }
        // TIMEOUT from a single reading: keep watching until our own deadline.
    }
    const geoOpts = { enableHighAccuracy: true, maximumAge: 0, timeout: maxWaitMs }
    const watchId = navigator.geolocation.watchPosition(onPos, onErr, geoOpts)
    // Also ask once for any reading from the last few seconds, so a position arrives even when the
    // device is still and the watcher stays silent. The server rejects fixes older than 2 minutes.
    navigator.geolocation.getCurrentPosition(onPos, onErr, { ...geoOpts, maximumAge: RECENT_MS })
    // Desktops without GPS often never answer a high-accuracy request; a plain one returns a Wi-Fi/IP estimate.
    if (allowCoarse) {
      navigator.geolocation.getCurrentPosition(onPos, onErr, { enableHighAccuracy: false, maximumAge: 600000, timeout: maxWaitMs })
    }

    const timer = setTimeout(() => {
      finish(() =>
        best ? resolve(best) : reject(new GeoError('TIMEOUT', 'Could not get a GPS fix in time. Move near a window or outdoors and try again.')),
      )
    }, maxWaitMs)
  })
}

const R = 6371008.8

/** Great-circle distance in metres (same formula as the backend). */
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)))
}

/** The office whose boundary the point is closest to (negative = inside). */
export function nearestOffice(lat: number, lng: number, offices: Office[]) {
  let best: { office: Office; distance: number; edge: number } | null = null
  for (const o of offices) {
    if (!o.active) continue
    const d = distanceMeters(lat, lng, o.latitude, o.longitude)
    const edge = d - o.radius
    if (!best || edge < best.edge) best = { office: o, distance: d, edge }
  }
  return best
}

export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)} m`
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`
}

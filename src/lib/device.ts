// A random id kept in this browser. The backend binds each account to the first
// device that checks in, so signing in for a colleague from another phone is refused.
const KEY = 'geoattend.deviceId'

export function deviceId(): string {
  let id = localStorage.getItem(KEY)
  if (!id) {
    // randomUUID needs a secure context; getRandomValues works everywhere.
    id =
      typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b: number) => b.toString(16).padStart(2, '0')).join('')
    localStorage.setItem(KEY, id)
  }
  return id
}

// Thin fetch wrapper: adds the bearer token, parses the backend's ErrorResponse,
// and signs the user out when the token is no longer accepted.

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '/api'
const TOKEN_KEY = 'geoattend.token'

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: Record<string, unknown> = {},
  ) {
    super(message)
  }

  /** Field-level validation messages, keyed by request field name. */
  get fields(): Record<string, string> {
    return (this.details.fields as Record<string, string>) ?? {}
  }
}

let onUnauthorized: (() => void) | null = null
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn
}

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

type Query = Record<string, string | number | boolean | null | undefined>

function url(path: string, query?: Query) {
  const qs = query
    ? Object.entries(query)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&')
    : ''
  return `${BASE}${path}${qs ? `?${qs}` : ''}`
}

async function request(method: string, path: string, body?: unknown, query?: Query): Promise<Response> {
  const headers: Record<string, string> = {}
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let res: Response
  try {
    res = await fetch(url(path, query), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check your connection and try again.')
  }

  if (!res.ok) {
    let data: { code?: string; message?: string; details?: Record<string, unknown> } = {}
    try {
      data = await res.json()
    } catch {
      /* not JSON */
    }
    if (res.status === 401 && token && !path.startsWith('/auth/')) onUnauthorized?.()
    throw new ApiError(res.status, data.code ?? `HTTP_${res.status}`, data.message ?? res.statusText, data.details ?? {})
  }
  return res
}

async function json<T>(method: string, path: string, body?: unknown, query?: Query): Promise<T> {
  const res = await request(method, path, body, query)
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return (text ? JSON.parse(text) : undefined) as T
}

export const api = {
  get: <T>(path: string, query?: Query) => json<T>('GET', path, undefined, query),
  post: <T>(path: string, body?: unknown, query?: Query) => json<T>('POST', path, body ?? {}, query),
  put: <T>(path: string, body: unknown) => json<T>('PUT', path, body),
  del: <T>(path: string) => json<T>('DELETE', path),

  /** Downloads a file (e.g. the CSV report) using the auth header. */
  async download(path: string, query: Query, fallbackName: string) {
    const res = await request('GET', path, undefined, query)
    const cd = res.headers.get('Content-Disposition') ?? ''
    const name = /filename="?([^"]+)"?/.exec(cd)?.[1] ?? fallbackName
    const blob = await res.blob()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  },
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message
  return 'Something went wrong'
}
